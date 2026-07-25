// import { Dashboards, DashboardsHistory } from '/imports/database/collections/dashboards.js';
import { Mongo } from 'meteor/mongo';


export const Dashboards = new Mongo.Collection("dashboards");
export const DashboardsHistory = new Mongo.Collection("dashboards_history");

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [Dashboards, DashboardsHistory].forEach(setupCollection);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Dashboards = Dashboards;
  global.DEV.DashboardsHistory = DashboardsHistory;
}
