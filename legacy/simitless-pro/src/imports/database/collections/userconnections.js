// import { UserConnections } from '/imports/database/collections/userconnections.js';
import { Mongo } from 'meteor/mongo';

export const UserConnections = new Mongo.Collection("user_status_sessions");

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(UserConnections);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.UserConnections = UserConnections;
}
