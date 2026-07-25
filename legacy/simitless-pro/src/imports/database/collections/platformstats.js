import { Mongo } from 'meteor/mongo';
// import { PlatformStats } from '/imports/database/collections/platformstats.js';

export const PlatformStats = new Mongo.Collection('platformstats'); //holds stats for the platform

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(PlatformStats);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.PlatformStats = PlatformStats;
}
