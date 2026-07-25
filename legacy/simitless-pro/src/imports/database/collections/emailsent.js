// import { EmailSent } from '/imports/database/collections/emailsent.js';
import { Mongo } from 'meteor/mongo';

// This collection holds the details of automated emails sent by the system
export const EmailSent = new Mongo.Collection("emailSent");

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(EmailSent);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.EmailSent = EmailSent;
}
