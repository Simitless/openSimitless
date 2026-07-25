import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { DataOut } from '/imports/data/export/dataOut.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import { Random } from 'meteor/random';
import rwindow from '/imports/tools/client/rwindow.js';
// import nv from 'nvd3';
// import '/node_modules/nvd3/build/nv.d3.min.css';
import d3 from 'd3'; // select // time //format
import './graphRender.html';

//console.log("LOAD graphRender.js");

Template.graphRenderLoader.onCreated(function () {
  this.autorun(() => {
    const context = Template.currentData();
    if(context && context.graphId || Router.getParam("graphId")){
      Meteor.subscribeTemplate(this, "graph.details", (context && context.graphId)? context.graphId: Router.getParam("graphId"));
    }
  });
});

Template.graphRenderLoader.helpers({
  graphData: function (graphId) {
    return Graphs.findOne({ _id: graphId ? graphId : Router.getParam("graphId") });
  },
  seriesFromGraphId: function(graphId){
    return GraphSeries.find({ graphId: graphId });
  },
});


Template.graphRender.onCreated(function () {
  this.publicationId = "grpub"+Random.id();
  this.autorun(() => {
    const context = this.data.graph;

    Meteor.subscribeTemplate(this, "type.data.list",
      this.publicationId,
      context.typeId,
      context.parentId ? context.parentId : null,
      context.text,
      context.ids,
      null, // skip
      null, //limit
      null, //sort
      context.filter,
      Locale.getLanguage() //lang
    ); // subscribe to the posts document
    //instance.svgHtmlHeight.set(parseInt(document.getElementsByClassName("graph_width")[0].offsetWidth) / 4 * 3);
  });
});

Template.drawGraph.onCreated(function(){
  //TODO import nvd3 and d3 here instead of on top so we're sure it's loaded only when needed
  this.clientWidth = new ReactiveVar(0);
});

Template.drawGraph.helpers({
  chartHeight: function(graph){
    return parseInt(Template.instance().clientWidth.get()) / parseInt(graph.generalOptions.aspectX) * parseInt(graph.generalOptions.aspectY);
  }
});

Template.drawGraph.onCreated(function(){
  this.loadingGraph = new ReactiveVar(false);
});

Template.drawGraph.onRendered(function () {
  const graphId = this.data.graph._id;
  const app = this.data.app;
  const template = this;

  // observe window and container size
  this.autorun(_.debounce(()=>{
    const screenSize = rwindow.get('screen');
    template.clientWidth.set(template.find(`#chart_${graphId}`).clientWidth);
  }), 250);

  // draw graph
  this.autorun(()=>{
    const context = Template.currentData();
    const svgSelector = `#chart_${graphId}`;
    // drawGraph(app, svgSelector, context.graph, context.graphSeries, this.data.publicationId, (isReady)=>{
    //   this.loadingGraph.set(!isReady);
    // });
  });
});

function drawGraph(app, svgSelector, graph, graphSeries, publicationId = null, ready) {
  d3.select(svgSelector+' svg').remove();
  if(ready) ready(false);

  if(_.isArray(graphSeries) && graphSeries.length > 0 || _.isObject(graphSeries) && graphSeries.count && graphSeries.count() > 0) {
    d3.select(svgSelector).insert("svg", ":first-child");
    const graphSVGParent = $(svgSelector);
    const graphParentWidth = parseInt(graphSVGParent.width());
    graph.generalOptions.width = graphParentWidth;
    graph.generalOptions.height = graphParentWidth / parseInt(graph.generalOptions.aspectX) * parseInt(graph.generalOptions.aspectY);
    graph.generalOptions.noData = Locale.translate('graph_no_data');
    graphSVGParent.height(graph.generalOptions.height);

    let graphFunct;
    switch (graph.graphType) {
      case "lineNumbers":
      case "lineDate":
      case "multiBarNumbers":
      case "multiBarDate":
        graphFunct = function drawMultiBar() {
          let dateFormat = false;

          // build the chart based on setting (line or bar)
          const chart = ((graph.graphType == "lineNumbers" || graph.graphType == "lineDate")? nv.models.lineChart() : nv.models.multiBarChart());
          chart.options(_.extend({}, graph.generalOptions, graph.specificOptions)); // apply the options

          // determine if the graph should have dates or not and which date format
          const graphSeriesX = _.isArray(graphSeries) && graphSeries[0] || _.isObject(graphSeries) && graphSeries.fetch()[0];
          if(graphSeriesX){
            let type = SystemFields.getMetaType(graphSeriesX.src.x);
            if(!type || !type.as) type = Types.findOne({ _id: graphSeriesX.src.x });
            if(type && type.as){
              dateFormat = SystemFields.isDateTimeField(type.as) && '%Y-%m-%d %H:%M:%S'
                        || SystemFields.isDateField(type.as) && '%Y-%m-%d';
            } // else, try with "not a date"
          }

          // define the x axis and how to load its data
          const xLabel = (graph.axes && graph.axes.x) || Locale.translate('graph_default_label_x');
          if(dateFormat){
            chart.x(function(d){return new Date(d.x);}) // set up data loading for dates (stored as ISO in our db)

            chart.xAxis                 // setup the axis with date thicks
              .axisLabel(xLabel)
              .tickFormat(d => {
                return d3.time.format(dateFormat)(new Date(d)); //%Y-%m-%d
              }).rotateLabels(-45);
          }else{
            chart.xAxis                 // setup normal number axis as it's not a date we're dealing with
              .axisLabel(xLabel)
              .tickFormat(d3.format(',r'));
          }

          chart.yAxis                   // set up Y axis. easy, it's always a number
            .axisLabel((graph.axes && graph.axes.y) || Locale.translate('graph_default_label_y'))
            .tickFormat(d3.format(',r'));

          d3.select(svgSelector+' svg')       //select the <svg> element you want to render the chart in.
            .datum([{values: [{ x: 0, y: 0 }], key: 'Data' }])
            .call(chart);

          return chart;
        };
        break;
      case "discreteBar":
        graphFunct = function drawDiscreteBar() {
          const chart = nv.models.discreteBarChart()
          .x(function (d) { return d.label })                                                     //specify the data accessors.
          .y(function (d) { return d.value });

          chart.options(_.extend({}, graph.generalOptions, graph.specificOptions));                   //combine all options for the graph, general and graph specific

          d3.select(svgSelector+' svg')
            .datum([{ key: "", values: [{"label": "", "value": 0 }] }])
            .call(chart);

          return chart;
        };
        break;
      case "pie":
        graphFunct = function drawPie() {
          const chart = nv.models.pieChart()
            .x(function (d) { return d.label })                                                   //specify the data accessors.
            .y(function (d) { return d.value });

          chart.options(_.extend({}, graph.generalOptions, graph.specificOptions)); //combine all options for the graph, general and graph specific

          d3.select(svgSelector+' svg')
            .datum([{"label": "", "value": 0, }]) //dummy data to draw a graph without issues
            .call(chart);

          return chart;
        };
        break;
    }
    if(graphFunct){
      nv.addGraph(graphFunct, function populateGraphData(chart) {
        graphSeries.forEach((series, index) => {

          // build up basic definition
          const definition = {
            key: series.key || Locale.translate('graph_series_name_default', {index}),
            values: (series.cache == 'page' || series.cache == 'cache')? series.values : DataOut.graphData(app, series, publicationId),
            //color: series.options.color,
          };

          let svgData = [];

          // do graph-type specific processing
          switch (graph.graphType){
            case "pie":                   svgData = definition.values; break;  // pie has a different way of setting values
            case "multiBarNumbers":
            case "multiBarDate":
                  definition.bar = true;  // set the graph as a bar before continuing
            case "lineNumbers":
            case "lineDate":
            case "discreteBar":           svgData.push(definition); break; // set the values for this series
          }

          d3.select(svgSelector+' svg').datum(svgData).call(chart);
          if(ready) ready(true);
        });
      });
    }
  }else{
    console.warn("Cannot render graph, no series defined, refresh the page?"); //TODO show error message proposing to refresh the page or even refresh automatically (maybe a bad idea)?
  }
}
