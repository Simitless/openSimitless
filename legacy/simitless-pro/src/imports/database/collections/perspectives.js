// import { LocalPerspectives, SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { Mongo } from 'meteor/mongo';

if(Meteor.isClient){
  export const LocalPerspectives = new Mongo.Collection(null);
}

export const SavedPerspectives = new Mongo.Collection("dataSearch");

if(Meteor.isClient){
  SavedPerspectives.get = function(searchId){
    return SavedPerspectives.findOne({_id: searchId});
  }

  SavedPerspectives.getPublicSearch = function(typeId){
    return SavedPerspectives.find({typeId: typeId, public: true}).fetch();
  }

  SavedPerspectives.getUserSearch = function(typeId){
    return SavedPerspectives.find({typeId: typeId, by: Meteor.userId()});
  }

  SavedPerspectives.getPrivateUserSearch = function(typeId){
    return SavedPerspectives.find({typeId: typeId, by: Meteor.userId(),$or: [{public: false}, {public: {$exists: false}}]});
  }

  Template.registerHelper("SavedPerspectives", ()=>SavedPerspectives);
  Template.registerHelper("LocalPerspectives", ()=>LocalPerspectives);
}

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(SavedPerspectives);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.SavedPerspectives = SavedPerspectives;
}
