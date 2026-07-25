// import { TransformModels } from '/imports/database/collections/transformModels.js';
import { Mongo } from 'meteor/mongo';

// import { TransformModels } from '/imports/database/collections/transformModels.js';
export const TransformModels = new Mongo.Collection("printmodels");

TransformModels.get = function(modelId){
  return TransformModels.findOne({_id: modelId});
}

TransformModels.count = function(typeId){
  return TransformModels.find({typeId}).count();
}

TransformModels.getModelsOfType = function(typeId){
  return TransformModels.find({typeId}).fetch();
}

TransformModels.getWithOptions = function(typeId, options){
  const opts = _.object(_.ensureArray(options).map((o)=>{ return [o,true]; }));
  return TransformModels.find(_.extend(opts,{typeId})).fetch();
}

if(Meteor.isClient){
  Template.registerHelper("TransformModels", ()=>TransformModels);
}

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  setupCollection(TransformModels);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.TransformModels = TransformModels;
}
