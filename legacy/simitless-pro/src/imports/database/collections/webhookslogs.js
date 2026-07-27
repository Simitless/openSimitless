// import { WebhooksLogs } from '/imports/database/collections/webhookslogs.js';
import { Mongo } from 'meteor/mongo';

export const WebhooksLogs = new Mongo.Collection('webhooksLogs');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(WebhooksLogs);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.WebhooksLogs = WebhooksLogs;
}
