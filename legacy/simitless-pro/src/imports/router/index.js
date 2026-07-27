import '/imports/startup/both/underscore.js';
import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { FlowRouter } from 'meteor/ostrio:flow-router-extra';
import { Renderer } from './renderer.js';
import { Tracker } from 'meteor/tracker';
import { Template } from 'meteor/templating';
import { RegexpValidate } from '/imports/tools/regexpValidate.js';
import { Locale } from '/imports/locales/';

//console.log("LOAD router/index.js");

// FlowRouter.decodeQueryParamsOnce = false;

if(Meteor.isServer){
  import { Accounts } from '/imports/security/accounts/server/enhancedAccounts.js';
}else{
  import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
}

export const Router = {
  routes: [],
  // build our own helpers because of https://www.bountysource.com/issues/29401135-part-of-flowrouters-reactive-api-stops-responding
  // _redirected: new ReactiveVar(true),
  watchPathChange: function(){ return FlowRouter.watchPathChange();},
  getURL: function(){ return FlowRouter.current().path;},
  getFullURL: function(){ Router.watchPathChange(); return document.location.href},
  getDocumentLocation: function(){ Router.watchPathChange(); return document.location}, // .origin .host
  getPath: function(){ const url = FlowRouter.current().path; return '/'+url.split('/').slice(2).join('/');},
  setParams: function(params){ Meteor.defer(()=>{FlowRouter.setParams(params)});},
  getParam: function(param){ return FlowRouter.getParam(param); },
  getHash: function(){ return FlowRouter.current().context.hash; },
  setQueryParam: function(param){  Meteor.defer(()=>{return FlowRouter.setQueryParams(param);}) },
  getQueryParam: function(param){ return FlowRouter.getQueryParam(param);},
  getQueryParamNonReactive: function(param){ return FlowRouter._current.queryParams[key]; },
  getQueryParams: function(){ return FlowRouter.current().queryParams; },
  getRouteName: function(){ return FlowRouter.getRouteName();},
  getRouteDisplayName: async function(routeName, defaultName = null){
    // Router.watchPathChange();
    const def = _.findWhere(Router.routes, {name: routeName});
    if(def){
      if(!def.title){
        if(def.name){
          const routeNameKey = 'route_title_'+def.name.replace(/\./g, '_');
          const name = Locale.translate(routeNameKey);
          if(name == routeNameKey){
            return defaultName || def.name
          }else return name || defaultName;
        }else return def.url;
      }else{
        return ((typeof def.title) == "function")? await def.title() : def.title;
      }
    }
    return '';
  },
  isRouteName: function(routeNames){
    if(routeNames.indexOf(",") > 0){
      return !!~routeNames.split(",").indexOf(Router.getRouteName());
    }else return routeNames == Router.getRouteName();
  },
  routeNameStartsWith: function(routeNames){
    // Router.watchPathChange();
    if(routeNames.indexOf(",") > 0){
      const routeNamesArray = routeNames.split(",");
      for(let i=0; i< routeNamesArray.length; i++){
        if(s.startsWith(Router.getRouteName(), routeNamesArray[i])) return true;
      }
    }else return s.startsWith(Router.getRouteName(), routeNames);
  },
  getComputeRouteNameKey: function(){return 'route_title_compute_'+s.replaceAll(Router.getRouteName(), '\\.', '_')},
  go: function(pathDef, params, queryParams){
    SimLog.debug("Router.go", Router.currentLocale()+pathDef, params, queryParams);
    Meteor.defer(()=>{
      FlowRouter.go(Router.currentLocale()+pathDef, params, queryParams);
    });
  }, //;
  redirect: function(pathDef, params, queryParams){
    SimLog.debug("Router.redirect", Router.currentLocale()+pathDef, params, queryParams);
    Meteor.defer(()=>{
      FlowRouter.redirect(Router.currentLocale()+pathDef, params, queryParams);
    });
  }, //;
  currentLocale: function(){ return '/'+Locale.currentUserLocaleOrDefault();},
  reload: function(){ FlowRouter.reload();},

  helpers: {
    titleFromApp: async function(){
      const urlid = Router.getParam('appUrlId');
      if(urlid){
        const { Applications } = await import('/imports/database/collections/applications.js');
        const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
        if(app){
          const appName = Locale.field(app, 'name', app);
          if(appName) return Locale.translate(Router.getComputeRouteNameKey(), {app_name: appName}) || appName;
        }
      }
    },
  },
}

// to reformat routes, use the following regex in atom or compatible (need to be run in each file apparently)
// ^Router.route(.*)\{(((.*)\r\n)*?)\}\);
// FlowRouter.route$1Router.buildroute({$2}));

// to change get params use regex
// Router.current\(\).params.([a-zA-Z1-9]*)
// FlowRouter.getParam("$1")

// and with another regex, move the definition to a decentralized one
// FlowRouter\.route\((.*), Router.buildroute\(\{([.\n\s\w:\'\"\`,\(\)\{\[=$:\.\]\}\);\+\-\–]*)\n\}\)\);
// Router.buildroute({ \n\turl: $1,$2\n});

// Router.current().route.getName()  => Router.getRouteName()

//get a list of the variables requested in the url
function getVarNames(str) {
  const vars = [];
  str.replace(/\:(.*?)\//g, function(m) {
    vars.push(m.replace(":","").replace("/","").replace("?","").replace("*","").replace("+",""));
  });
  return vars;
}

const localeGroup = FlowRouter.group({
  prefix: '/:locale?',
  triggersEnter: [
    function(context, redirect, stop){
      const locale = context.params.locale;

      if(locale && RegexpValidate.locale(locale)){ // if valid locale, else it's just a page and we don't handle it.
        if (!~(Locale.availableLanguages.indexOf(locale))) { // if in the system
          SimLog.checkpoint("ROUTE GROUP TRIGGER NOT FOUND", locale, context);
          if(locale && Locale.acceptLanguages[locale]){
            Router.setParams({locale: Locale.acceptLanguages[locale]});
          }else{
            import('/imports/components/client/404.js').then(()=>{
              Renderer.render('error404', {id: 16, noLogin: true}); //TODO add a language not existing yet but maybe you want to help us?
              stop();
            });
          }
        }else{
          SimLog.checkpoint("ROUTE GROUP TRIGGER ALL OK", locale, context);
        }
      }else{
        SimLog.checkpoint("ROUTE GROUP TRIGGER NO LANGUAGE SET, apply default or user's default when ready", context);
        Tracker.autorun((computation) =>{
          // console.log("WAITING FOR LANGUAGE");
          const user = Meteor.user();
          if(user){
            SimLog.checkpoint("ROUTE user logged group trigger", user);
            // Router._redirected.toggle();
            computation.stop(); // this will redirect now that we have user preference, do not rerun
            // console.log("LANGUAGE FOUND");
            if(Accounts.isSignedUp()){
              SimLog.checkpoint("ROUTE redirect to favorite language", user, Accounts.isSignedUp(), context.path);
              FlowRouter.redirect("/" + (Locale.userLocale(user) || Locale.currentUserLocaleOrDefault()) + context.path);
            }else{
              SimLog.checkpoint("ROUTE redirect to default language", context.path);
              Router.redirect(context.path);
            }
          }else{
            SimLog.checkpoint("ROUTE No user logged in");
            Router.redirect(context.path); // load something as it is likelly right, so that it displays faster than user can load
          }
        });
      }
    }
  ]
});

if(Meteor.isServer){
  import { serverRouter } from  './server/routerInit.js';
  Router.server = serverRouter;
}


Router.buildroute = async function(def){
  // if redir, set on client and server
  if(def.redir){
    // redirected route
    const vars = getVarNames(def.redir);
    if(Meteor.isServer){
      // console.log("BUILD ROUTE", def.url, def);
      Router.server.route(def.url, function(params, req, res, next) {
        let dest = def.redir;
        vars.forEach(function(v){dest = dest.replace(":"+v, params[v])});
        SimLog.checkpoint("ROUTE SERVER REDIRECT", req.url, "TO", dest);
        res.writeHead(302, {'Location': dest}); res.end();
      });
      const serverRedir = "/:locale"+def.redir;
      const varsExtended = getVarNames(serverRedir);
      Router.server.route("/:locale"+def.url, function(params, req, res, next) {
        let dest = serverRedir;
        varsExtended.forEach(function(v){dest = dest.replace(":"+v, params[v])});
        SimLog.checkpoint("ROUTE SERVER REDIRECT", req.url, "TO", dest);
        res.writeHead(302, {'Location': dest}); res.end();
      });
    }

    localeGroup.route(def.url, { action: function (params, queryParams) {
      let dest = def.redir;
      vars.forEach(function(v){dest = dest.replace(":"+v, Router.getParam(v))});
      SimLog.checkpoint("ROUTE CLIENT REDIRECT", window.location.href, "TO", Router.currentLocale()+dest);
      Router.redirect(dest);
    }});
  }else{
    // normal route
    Router.routes.push(def);

    // load server imports directly
    if(Meteor.isServer && def.imports && def.imports.server && _.isFunction(def.imports.server)){
      await def.imports.server();
    }

    localeGroup.route(def.url, {
      name: def.name,
      triggersEnter: def.triggersEnter || undefined,
      triggersExit: def.triggersExit || undefined,
      action: async function (params, queryParams) {
        if(Meteor.isClient && def.imports && def.imports.client && _.isFunction(def.imports.client)) await def.imports.client();
        // if(def.beforeAction && _.isFunction(def.beforeAction)) await def.beforeAction(); // NOT USED ANYWHERE FOR NOW
        if(def.action && _.isFunction(def.action)){
          await def.action();
        }else{
          if(params.locale && RegexpValidate.locale(params.locale)){ // if valid locale, else it's just a page and we don't handle it, group settings should redirect.
            if (!~(Locale.availableLanguages.indexOf(params.locale))) { // if in the system
              SimLog.checkpoint("ROUTE CLIENT LANGUAGE NOT FOUND", params.locale);
              import('/imports/components/client/404.js').then(async ()=>{
                Renderer.render('error404', {id: 15, noLogin: true}); //TODO add a language not existing yet but maybe you want to help us?
                const { processError, processErrorLoc } = await import('/imports/tools/client/processError.js');
                Meteor.call("sendFeedbackEmail", "NEW LANGUAGE REQUESTED", "Unknown Language Requested", "Unknown language tried in the URL bar: \"" + params.locale + "\" by " + Meteor.userId() + ".", processErrorLoc(441));
              });
            }else{
              SimLog.checkpoint("ROUTE CLIENT RENDER", window.location.href, "AS", def.template, "route", def.name);
              if(def.layoutTemplate){
                Renderer.render(def.layoutTemplate, {main: def.template});
              }else{
                import('/imports/components/client/layout.js').then(()=>{
                  Renderer.render('layout', {main: def.template});
                });
              }
            }
          }

          if(Router.getQueryParam('ls')){
            const [loginFormTemplate, { Popups }] = await Promise.all([
              import('/imports/security/client/loginForm.js'),
              import('/imports/tools/client/popups/'),
            ]);
            if(!Accounts.popup){
              Accounts.popup = await Popups.template(Template.loginForm, {onTop: true, transparentBg: true, width: 'medium', backdrop: undefined});
            }
          }else if(!Router.getQueryParam('ls') && Accounts.popup){
            if(Accounts.popup.close && typeof Accounts.popup.close == 'function'){
              Accounts.popup.close();
            }
            Accounts.popup = null;
          }

        }

        if(Meteor.isClient){
          Meteor.setTimeout(()=>{
            if(def.imports && def.imports.postload && _.isFunction(def.imports.postload)) def.imports.postload();
          }, 5000);
        }
        // if(def.afterAction && _.isFunction(def.afterAction)) await def.afterAction(); // NOT USED ANYWHERE FOR NOW
      }
    });
  }
};

///////////////////////////////////////////// 404 /////////////////////////////////////////////
// set not Found default template
FlowRouter.route('*', {
  name: 'notFound',
  title: "404",
  action: function () {
    import('/imports/components/client/404.js').then(()=>{
      Renderer.render('error404', {id: 14, noLogin: true});
    });
  }
});

if(Meteor.isDevelopment){
  if(!global.DEV) global.DEV = {};
  global.DEV.Router = Router;
}

if(Meteor.isClient){

  Router.isAppIframe = function(){
    return window.self !== window.top && Router.getParam("appUrlId");
  };
  Router.windowLocationOrigin = function(){
    Router.watchPathChange();
    return window.location.origin;
  };
  Router.isConnected = function(argument){
    return Meteor.status().connected;
  };

  const functionsToRunNext = [];
  Router.afterNextPathChangeHook = function(funct){
    if(_.isFunction(funct)){
      functionsToRunNext.push(funct);
    }
  }


  Template.registerHelper("Router", function(){
    return Router;
  });


  // Keep track of the route display name
  Router._currentRouteDisplayName = new ReactiveVar(''),
  Router.getCurrentRouteDisplayName = function(){ return Router._currentRouteDisplayName.get(); },


  Meteor.setTimeout(()=>{
    Tracker.autorun(async ()=>{
      Router._currentRouteDisplayName.set(await Router.getRouteDisplayName(Router.getRouteName()));
      // console.log("ROUTE CHANGED", Router.getRouteName());
    });
  }, 1000); // let things load before route is set

  ////////////////////////////////////////// clean up screen popups and run hooks ////////////////////////////////////
  // add some router-triggered cleanup here on client

  Router.numRoutes = 0;

  Meteor.startup(function(){
    Tracker.autorun(function() {
      FlowRouter.watchPathChange();
      Meteor.setTimeout(()=>{ // don't slow down the rendering of the route

        Router.numRoutes++;
        if(!Session.keys.hideCookie && Router.numRoutes > 5) Session.set('hideCookie', true);

        functionsToRunNext.splice(0,functionsToRunNext.length).forEach((funct)=>{ funct()}); // empty array and execute each function that were removed
      }, 500);
    });
  })

  //////////////////////////////////////// AUTO ROUTES SCROLL /=////////////////////////////////////////
  // based on https://github.com/flean/flow-router-autoscroll/blob/master/client/autoscroll.js
  FlowRouterAutoscroll = { animationDuration: 200 };

  var scrollPositions = {};
  var backToPosition;

  // Keep track of the last position for every page in case we return to it
  // via the back button or history.
  var saveScrollPosition = function () {
    scrollPositions[window.location] = $(window).scrollTop();
  };

  window.onpopstate = function(event) {
    // We used the back button, find the position we were at on that page
    // last time
    backToPosition = scrollPositions[window.location];
  };

  // Scroll to the right place after changing routes. "The right place" is:
  // 1. The previous position if we're returning via the back button
  // 2. The top of page otherwise
  Router.scrollToTop = function () {
    // defer until after the DOM update so that the position can be correct
    Tracker.afterFlush(function () {
      var position;

      if (backToPosition) {
        position = backToPosition;
        backToPosition = null;
      }
      else {
        position = 0;
      }

      $('body,html').animate({
        scrollTop: position
      }, FlowRouterAutoscroll.animationDuration);
    });
  };

  FlowRouter.triggers.exit([saveScrollPosition]);
  FlowRouter.triggers.enter([Router.scrollToTop]);

  //////////////////////////////////////// DISCONNECT WHEN IDLE ////////////////////////////////////////
  // functions declaration
  function disconnectIfHidden() {
    removeDisconnectTimeout();

    if (document.hidden) {
      if(~disconnectVoids.indexOf(Router.getRouteName())){
        createDisconnectTimeout();
      }
    } else {
      Meteor.reconnect();
    }
  }

  function createDisconnectTimeout() {
    removeDisconnectTimeout();

    disconnectTimer = setTimeout(function () {
      Meteor.disconnect();
    }, disconnectTime);
  }

  function removeDisconnectTimeout() {
    if (disconnectTimer) {
      clearTimeout(disconnectTimer);
    }
  }

  // setup
  let disconnectTimer = null;

  // 120 seconds by default
  const disconnectTime = 120 * 1000;
  const disconnectVoids = ["type.import"]; // prevent disconnections

  Meteor.startup(disconnectIfHidden);

  document.addEventListener('visibilitychange', disconnectIfHidden);

  if (Meteor.isCordova) {
    document.addEventListener('resume', function () { Meteor.reconnect(); });
    document.addEventListener('pause', function () { createDisconnectTimeout(); });
  }
}
