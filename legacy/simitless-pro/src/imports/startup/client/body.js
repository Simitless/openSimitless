import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { Tracker } from 'meteor/tracker';
import { Template } from 'meteor/templating-runtime';

//console.log("LOAD body.js");

Meteor.startup(function(){
  // $('.loading_body').remove();
  $('.no-cookie').remove();

  if(Meteor.isDevelopment){
    $('body').addClass("devEnvBody");
  }

  Tracker.autorun(async function() {
    // Router.watchPathChange();
    const route = Router.getRouteName();
    const appUrlId = Router.getParam("appUrlId")
    let appId = "";
    if(appUrlId){
      const { Applications } = await import('/imports/database/collections/applications.js');
      appId = Applications.currentId();
    }
    const appBodyClass = ((appUrlId)?" body-isinapp body-isinapp-"+appId:"");
    if(route == "marketplace"){
      $('body').addClass("marketplaceBody"+appBodyClass);
    }else if(route == "landingId"+appBodyClass){
      $('body').addClass("landingPage"+appBodyClass);
    }else if(route == "editLandingId"){
      $('body').addClass("landingPage mainFramed has-drawer"+appBodyClass);
    }else{
      $('body').addClass("mainFramed has-drawer"+appBodyClass);
    }
  });
});
