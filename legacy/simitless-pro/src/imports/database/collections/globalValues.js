import { Mongo } from 'meteor/mongo';
// import { GlobalValues } from '/imports/database/collections/globalValues.js';

export const GlobalValues = new Mongo.Collection('globalValues'); //holds stats and global indicators

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(GlobalValues);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.GlobalValues = GlobalValues;
}
