// import { CalculationHistory } from '/imports/database/collections/calcHistory.js';
import { Mongo } from 'meteor/mongo';

export const CalculationHistory = new Mongo.Collection('calculation_history');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [CalculationHistory].forEach(setupCollection);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.CalculationHistory = CalculationHistory;
}
