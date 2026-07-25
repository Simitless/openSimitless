// import { UserEmailHistory } from '/imports/database/collections/emailhistory.js';
import { Mongo } from 'meteor/mongo';

//This collection will hold history of email address changes when a user changed Email his old email will be stored separately with his id
export const UserEmailHistory = new Mongo.Collection("emailHistory");

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(UserEmailHistory);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.UserEmailHistory = UserEmailHistory;
}
