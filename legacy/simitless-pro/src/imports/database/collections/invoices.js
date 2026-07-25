// import { Invoices } from '/imports/database/collections/invoices.js';
import { Mongo } from 'meteor/mongo';

export const Invoices = new Mongo.Collection('invoices');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(Invoices);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Invoices = Invoices;
}
