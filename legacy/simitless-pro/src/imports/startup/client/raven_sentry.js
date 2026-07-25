import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';

Meteor.startup(function () {
  if(Meteor.isProduction || Meteor.settings.public.Sentry.loadInDevMode){
    Meteor.setTimeout(()=>{
      import Raven from 'raven-js'; // load only after startup is completed
      Tracker.autorun((computation)=>{
        if(Meteor.deployDate && Meteor.deployDate.get()){
          computation.stop(); // ensure deployment date is here before starting
          Raven.config(Meteor.settings.public.Sentry.url,{
            // logger: 'javascript',
            environment: "client",
            release: Meteor.deployDate.get(),
          }).install();

          Tracker.autorun(function(){
            const user = Meteor.user();
            if(user){
              Raven.setUserContext({
                email: user.email && user.emails[0] && user.emails[0].address || "no address",
                name: user.profile && user.profile.name || "unnamed",
                username: user.username || "no username",
                id: user._id || "no user ID",
              });
            }else{
              Raven.setUserContext();
            }
          });
        }
      });
    }, 5000);
  }
});
