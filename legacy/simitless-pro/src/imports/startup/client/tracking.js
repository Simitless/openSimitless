import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { Tracker } from 'meteor/tracker';

Meteor.startup(function(){
  // check for ref, utm_* (utm_source, utm_campaign, utm_medium, utm_name, utm_term, etc...)
  // add document.referrer
  const locFields = ["host","origin","href","origin","pathname","port","protocol","search","hash"];
  const values = {
    location: _.pick(window.location,locFields),
    referrer: document.referrer,
  }
  locFields.forEach((l)=>{
    if(!values.location[l]) delete values.location[l];
  });

  values.ref = Router.getQueryParam("ref") || Router.getQueryParam("or") || Router.getQueryParam("o") || Router.getQueryParam("s") || Router.getQueryParam("ch") || Router.getQueryParam("utm");
  if(!values.ref) delete values.ref;
  values.query = Router.getQueryParams();
  if(!(values.query && _.keys(values.query).length > 0)) delete values.query;
  values.utm = _.pick(Router.getQueryParams(), ["utm_source", "utm_content", "utm_campaign", "utm_medium", "utm_name", "utm_term"]);
  if(!(values.utm && _.keys(values.utm).length > 0)) delete values.utm;
  if((values.utm && _.keys(values.utm).length > 0)){
    values.key = values.utm["utm_source"] || values.utm[_.keys(values.utm)[0]];
    if(!values.key) delete values.key;
  }

  SimLog.debug("sources Set", values);
  Meteor.call("setSessionSource", values);

  Tracker.autorun(function(){
    const user = Meteor.users.findOne({_id: Meteor.userId()},{fields: {username: 1, "profile.name": 1}});
    if(user){
      Meteor.call("setSessionUser", {
        username: user.username,
        name: user.profile && user.profile.name,
        id: user._id,
      });
    }
  });

  // record current/last session locale when it changes
  Tracker.autorun(function(){
    const newLang = Locale.getLanguage();
    if(newLang){
      SimLog.debug("LOCALE CHANGED", newLang);
      Meteor.call("setSessionLocale", newLang);
    }
  });

  // record current/last url of session
  Tracker.autorun(function(){
    const newUrl = Router.getURL();
    if(newUrl){
      SimLog.debug("URL CHANGED", newUrl);
      Meteor.call("setSessionUrl", newUrl);
    }
  });

  // 2 secords after the document is ready record how timings were loaded for stats reasons
  $(document).ready(() =>{
    Meteor.setTimeout(()=>{
      // based on https://github.com/dj10dj100/window-performance-statistics/blob/master/index.js

      const performanceLoggingData = {
        codeVersion: Meteor.deployDate && Meteor.deployDate.get(), // add the current version of the code to the stats
      };

      if (window && window.performance) {
        const perfData = window.performance.timing;

        performanceLoggingData.pageComplete = perfData.loadEventEnd - perfData.navigationStart; //page load
        performanceLoggingData.responseTime = perfData.responseEnd - perfData.requestStart; //responseTime
        performanceLoggingData.domComplete = perfData.domComplete - perfData.domLoading; //page render time
        performanceLoggingData.dns = perfData.domainLookupEnd - perfData.domainLookupStart; //dns lookup
        performanceLoggingData.ttfb = perfData.responseStart - perfData.navigationStart; //time to first byte
        performanceLoggingData.tti = perfData.domInteractive - perfData.domLoading; //time to interactive
      }

      try{
        // https://caniuse.com/#feat=netinfo
        if(navigator && navigator.connection){
          performanceLoggingData.downlink = navigator.connection.downlink;
          performanceLoggingData.downloadMax = navigator.connection.downloadMax;
          performanceLoggingData.effectiveType = navigator.connection.effectiveType || navigator.connection.type;
          performanceLoggingData.rtt = navigator.connection.rtt;
        }
      }catch(e){
        console.log("navigator.connection is not available on this browser");
      }

      Meteor.call("recordPageTimeStats", performanceLoggingData);
    }, 20000);
  });

});
