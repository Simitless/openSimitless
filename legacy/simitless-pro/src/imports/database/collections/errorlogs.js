// import { ErrorLogs } from '/imports/database/collections/errorlogs.js';
import { Mongo } from 'meteor/mongo';

export const ErrorLogs = new Mongo.Collection('clientErrorLogs');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(ErrorLogs);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.ErrorLogs = ErrorLogs;
}
