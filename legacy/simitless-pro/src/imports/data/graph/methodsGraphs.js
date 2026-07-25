import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { GraphConfig } from '/imports/data/graph/graphConfig.js';
import { DataOut } from '/imports/data/export/dataOut.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsGraphs.js");

export const GraphFunctions = {
  createGraph: function (callerId, userId, graphContext) {
    SimLog.path({callerId, userId, graphContext});
    check(graphContext, Object);

    const modDate = (new Date()).toISOString();

    const graph = {
      on:  modDate,
      by: userId,
      mod: modDate,
      modby: userId,
      appId: graphContext.appId,
      orgId: graphContext.orgId,
      generalOptions: GraphConfig.generalGraphOptions,
      // graphType: 'lineNumbers', // the graph type. default is bar chart?
      // axes: {x:"", y:""},
      // specificOptions: GraphConfig.getGraphType("lineNumbers").options,
    }

    if(graphContext.title) graph.title = graphContext.title;
    if(graphContext.parentId) graph.parentId = graphContext.parentId;
    if(graphContext.typeId) graph.typeId = graphContext.typeId;
    if(graphContext.sort) graph.sort =  graphContext.sort;
    if(graphContext.skip) graph.skip = graphContext.skip;
    if(graphContext.text) graph.text = graphContext.text;
    if(graphContext.lang) graph.lang = graphContext.lang;
    if(graphContext.ids) graph.ids = graphContext.ids;
    if(graphContext.limit) graph.limit = graphContext.limit;
    if(graphContext.columns) graph.columns = graphContext.columns;
    if(graphContext.filter) graph.filter = graphContext.filter;

    return Graphs.insert(graph);
  },
  removeGraph: function (callerId, userId, graphId) {
    SimLog.path({callerId, userId, graphId});
    check(graphId, String);

    var graphObject = Graphs.findOne({_id: graphId});

    if(graphObject){
      // delete GraphSeries for that graph as well
      GraphSeries.find({graphId: graphId}).forEach(function(graphSerie){
        GraphFunctions.removeGraphSerie(callerId, userId, graphSerie._id);
      });

      Graphs.remove({_id: graphId});
    }
  },
  createGraphSerie: function (callerId, userId, graphSerie) {
    SimLog.path({callerId, userId, graphSerie});
    check(graphSerie, Object);

    const graphSeriesCount = GraphSeries.findOne({ graphId: graphSerie.graphId }, { sort: { "options.number": -1 } });
    const number = graphSeriesCount ? parseInt(graphSeriesCount.options.number) + 1 : 1;

    const modDate = (new Date()).toISOString();
    graphSerie.on =  modDate;
    graphSerie.by = userId;
    graphSerie.mod = modDate;
    graphSerie.modby = userId;
    graphSerie.key = graphSerie.key || Locale.translate('graph_title_placeholder', {num: number}),
    graphSerie.options = {
      number: number,
      color: "#080808"
    };

    if(graphSerie.cache == "page" || graphSerie.cache == "cache"){
      graphSerie.values = DataOut.graphData(Applications.findOne({_id: graphSerie.appId}, {fields: {lang: 1, langs: 1}}), graphSerie);
    }

    return GraphSeries.insert(graphSerie);
  },
  removeGraphSerie: function (callerId, userId, graphSeriesId) {
    SimLog.path({callerId, userId, graphSeriesId});
    check(graphSeriesId, Match.DocumentId);
    GraphSeries.remove({_id: graphSeriesId});
  },
};


Meteor.methods({
  createGraph: function (graphContext) {
    SimLog.path({"graphContext.title": graphContext.title});
    check(graphContext, Object);
    SystemRoles.checkHasRight('create', ['dash', 'landing'], graphContext.appId, Meteor.user(), 355);

    return GraphFunctions.createGraph(Meteor.userId(), Meteor.userId(), graphContext);
  },
  removeGraph: function (graphId) {
    SimLog.path({graphId});
    check(graphId, String);

    return GraphFunctions.removeGraph(Meteor.userId(), Meteor.userId(), graphId);
  },
  createGraphSerie: function (graphSerie) {
    SimLog.path({graphSerie});
    check(graphSerie, Object); //TODO check object is well formed
                              // const serieObject = {
                              //   graphId: template.data.graph._id,
                              //   appId:  //TODO create on server for added security?
                              //   orgId:
                              //   key: event.target.seriesName.value,
                              //   src: {}
                              // };
    SystemRoles.checkHasRight('create', ['dash', 'landing'], graphSerie.appId, Meteor.user(), 353);

    return GraphFunctions.createGraphSerie(Meteor.userId(), Meteor.userId(), graphSerie);
  },
  removeGraphSerie: function (graphSeriesId) {
    SimLog.path({graphSeriesId});
    check(graphSeriesId, Match.DocumentId);
    const graphSeries = GraphSeries.findOne({_id: graphSeriesId});
    check(graphSeries, Object);
    SystemRoles.checkHasRight('edit', ['dash', 'landing'], graphSeries.appId, Meteor.user(), 354);
    return GraphFunctions.removeGraphSerie(Meteor.userId(), Meteor.userId(), graphSeriesId);
  },
});
