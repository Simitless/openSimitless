import Raven from 'raven';

Meteor.startup(function () {
  if(Meteor.isProduction || Meteor.settings.public.Sentry.loadInDevMode){
    const sentryURL = Meteor.settings.Sentry.privateUrl;
    Raven.config(sentryURL, {
      environment: "server",
      release: Meteor.deployDate,
    }).install();

    // based on https://forums.meteor.com/t/sentry-raven-with-meteor-on-server/32383/4
    function wrapMethodHanderForErrors(name, originalHandler, methodMap) {
      methodMap[name] = function() {
        try{
          return originalHandler.apply(this, arguments);
        }catch(exception){
          if(exception.error == 403){ //&& exception.reason == "Access denied"
            // prevent reporting access denied to bug management to be easy on quotas, but still log it in our server
            console.log("== Access denied ==", JSON.stringify({origin: name, user: Meteor.userId(), args: arguments, context: this, exception}));
          }else{
            console.warn("Logging error in Sentry", JSON.stringify({origin: name, user: Meteor.userId(), args: arguments, context: this, exception}));
            Raven.captureException(exception);
          }
          // still pass on the exception to the calling function
          throw exception;
        }
      }
    }

    const originalMeteorMethods = Meteor.methods;
    // wrap future method handlers for capturing errors
    Meteor.methods = function(methodMap) {
      _.each(methodMap, function(handler, name) {
        wrapMethodHanderForErrors(name, handler, methodMap);
      });
      originalMeteorMethods(methodMap);
    };

    // wrap existing method handlers for capturing errors
    // console.log("Meteor.server", Meteor.server);
    _.each(Meteor.server.method_handlers, function(handler, name) {
      wrapMethodHanderForErrors(name, handler, Meteor.server.method_handlers);
    });
  }
});

// more options could be added from https://github.com/deepwell/meteor-raven/blob/master/lib/main.js but it's an old version of the API it seems
