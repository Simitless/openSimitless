// import { Landings, LandingsHistory, LandingsPublished } from '/imports/database/collections/landings.js';
import { Mongo } from 'meteor/mongo';

export const Landings = new Mongo.Collection('landings');
export const LandingsHistory = new Mongo.Collection('landings_history');
export const LandingsPublished = new Mongo.Collection('landingsPublished');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [Landings, LandingsHistory, LandingsPublished].forEach(setupCollection);
}

if(Meteor.isClient){
  import { Template } from 'meteor/templating';

  Landings.appHasPages = function (appId) { //hasLandingPage
    return Landings.findOne({ appId: appId }, { _id: 1 }) || LandingsPublished.findOne({ appId: appId }, { _id: 1 });
  }

  LandingsPublished.appHasPages = function (appId) { //landingPagePublished
    return LandingsPublished.findOne({ appId: appId }, { _id: 1 });
  }

  Landings.getImage = function(landing, large){ //landingImage
    if(landing && landing.image && (landing.image.url || landing.image.tn)){
      if(large === true || large === "large" || !landing.image.tn || landing.image.tn.length <= 0){
        return landing.image.url;
      }else{
        return landing.image.tn[0].url;
      }
    }else{
      if(large === true || large === "large"){
        return `//${Meteor.settings.public.servers.assets}/img/header.jpg`;
      }else{
        return `//${Meteor.settings.public.servers.assets}/img/tn_header.jpg`;
      }
    }
  }

  Template.registerHelper("Landings", ()=>Landings);
  Template.registerHelper("LandingsPublished", ()=>LandingsPublished);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Landings = Landings;
  global.DEV.LandingsHistory = LandingsHistory;
  global.DEV.LandingsPublished = LandingsPublished;
}
