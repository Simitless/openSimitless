// import { Applications, ApplicationsHistory } from '/imports/database/collections/applications.js';
// import { Applications } from '/imports/database/collections/applications.js';
import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { Mongo } from 'meteor/mongo';

const Applications = new Mongo.Collection('applications');
const ApplicationsHistory = new Mongo.Collection('applications_history');


Applications.findFromUrlId = function(appUrlId, options ={}){
  if(appUrlId)
    return Applications.findOne(
      _.extend({$or: [{_id: appUrlId},{urlid: appUrlId},{pastid: appUrlId},{domains: appUrlId}]}, options.query || {}),
      (options.fields && {fields: options.fields}) || undefined
    );
}

Applications.get = function (appId) {
  if(appId){
    return Applications.findOne({_id: appId});
  }
};

Applications.fromWorkspace = function (wsId) {
  if(wsId)
    return Applications.find({orgId: wsId}).fetch();
};

Applications.appIcon = function(app, large){
  if(app && app.icon && (app.icon.url || app.icon.tn)){
    if(large === true || large === "large" || !app.icon.tn || app.icon.tn.length <= 0){
      return app.icon.url;
    }else{
      return app.icon.tn[0].url;
    }
  }else{
    return `//${Meteor.settings.public.servers.assets}/img/icons/app${app && app.on && (app.on.substr(21,2)%6 +1) || 1}.png`;
  }
}

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [Applications, ApplicationsHistory].forEach(setupCollection);

  // Router.getParam not available on server
  // Applications.current = function(){
  //   // const urlid = ;
  //   // // console.log("current App refresh");
  //   // // Tracker.onInvalidate(() => console.trace());
  //   // if(urlid)
  //     return Applications.findFromUrlId(Router.getParam("appUrlId"));
  // };
  //
  // Applications.currentId = function(){
  //   const app = Applications.findFromUrlId(Router.getParam("appUrlId"), {fields: {_id: 1}});
  //   if(app){
  //     return app._id;
  //   }
  // };

}

if(Meteor.isClient) {
  import { Template } from 'meteor/templating';

  //console.log("LOAD db/applications.js");

  Applications.current = function(){
    // const urlid = ;
    // // console.log("current App refresh");
    // // Tracker.onInvalidate(() => console.trace());
    // if(urlid)
      return Applications.findFromUrlId(Router.getParam("appUrlId"));
  };

  Applications.currentId = function(){
    const app = Applications.findFromUrlId(Router.getParam("appUrlId"), {fields: {_id: 1}});
    if(app){
      return app._id;
    }
  };

  Template.registerHelper("Applications", ()=>Applications);
}

export {Applications, ApplicationsHistory};
if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Applications = Applications;
  global.DEV.ApplicationsHistory = ApplicationsHistory;
}
