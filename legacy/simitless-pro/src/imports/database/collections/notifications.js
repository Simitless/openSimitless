// import { Notifications } from '/imports/database/collections/notifications.js';
import { Mongo } from 'meteor/mongo';

export const Notifications = new Mongo.Collection("notifications");

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(Notifications);
}

if(Meteor.isServer || Meteor.isDevelopment){
  if(!global.DEV) global.DEV = {};
  global.DEV.Notifications = Notifications;
}
