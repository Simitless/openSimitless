// import { HistorySessions, UsersHistory } from '/imports/database/collections/usershistory.js';
import { Mongo } from 'meteor/mongo';

export const HistorySessions = new Mongo.Collection('historySessions'); //HistorySessions is a collection to store the history of users ever connected to the server
export const UsersHistory = new Mongo.Collection('users_history');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [HistorySessions, UsersHistory].forEach(setupCollection);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.HistorySessions = HistorySessions;
  global.DEV.UsersHistory = UsersHistory;
}
