// import { EditLocks } from '/imports/database/collections/editlocks.js';
import { Mongo } from 'meteor/mongo';

export const EditLocks = new Mongo.Collection("editLocks");

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(EditLocks);
}


EditLocks.getLock = (fieldId)=>{
  return EditLocks.findOne({inputId: fieldId});
};

EditLocks.isLocked = (fieldId)=>{
  const lock = EditLocks.findOne({inputId: fieldId}, {fields: {connectionId: 1}});
  if(lock){
    return lock.connectionId != Meteor.connection._lastSessionId;
  }else return false;
}


if(Meteor.isClient) {
  import { Template } from 'meteor/templating';

  Template.registerHelper("EditLocks", ()=>EditLocks);
}


if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.EditLocks = EditLocks;
}
