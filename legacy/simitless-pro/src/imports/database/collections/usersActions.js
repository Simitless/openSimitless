import { Mongo } from 'meteor/mongo';
// import { UsersActions } from '/imports/database/collections/usersActions.js';

export const UsersActions = new Mongo.Collection('usersActions'); //holds stats and global indicators

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(UsersActions);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.UsersActions = UsersActions;
}
