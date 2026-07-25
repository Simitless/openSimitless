// import { Invitations } from '/imports/database/collections/invitations.js';
import { Mongo } from 'meteor/mongo';

export const Invitations = new Mongo.Collection('invitations');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(Invitations);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Invitations = Invitations;
}
