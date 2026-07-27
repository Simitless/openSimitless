// import { Prospects } from '/imports/database/collections/prospects.js';
import { Mongo } from 'meteor/mongo';

export const Prospects = new Mongo.Collection('prospects');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(Prospects);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Prospects = Prospects;
}
