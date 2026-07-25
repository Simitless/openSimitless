// import { Graphs, GraphsHistory, GraphSeries, GraphSeriesHistory } from '/imports/database/collections/graphs.js';
import { Mongo } from 'meteor/mongo';

export const Graphs = new Mongo.Collection("graphs");
export const GraphsHistory = new Mongo.Collection("graphs_history");

export const GraphSeries = new Mongo.Collection("graphseries");
export const GraphSeriesHistory = new Mongo.Collection("graphseries_history");

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [Graphs, GraphsHistory, GraphSeries, GraphSeriesHistory].forEach(setupCollection);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Graphs = Graphs;
  global.DEV.GraphsHistory = GraphsHistory;
  global.DEV.GraphSeries = GraphSeries;
  global.DEV.GraphSeriesHistory = GraphSeriesHistory;
}
