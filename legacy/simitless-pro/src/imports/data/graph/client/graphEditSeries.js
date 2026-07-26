import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { GraphConfig } from '/imports/data/graph/graphConfig.js';
import { Types } from '/imports/database/collections/types.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './graphEditSeries.html';

//console.log("LOAD graphEditSeries.js");

Template.graphEditColumns.helpers({
  seriesFor: function (graphType) {
    const graphTypesParams = GraphConfig.getGraphType(graphType);
    if (graphTypesParams) return graphTypesParams.series;
  },
  maxNumSeries: function (graphTypeCode) {
    const graphType = GraphConfig.getGraphType(graphTypeCode)
    if (graphType)
      return graphType.max;
    else return 1;
  },
  hasEnoughSeries: function (graph, series) {
    const graphTypesParams = GraphConfig.getGraphType(graph.graphType);
    return series.count() >= graphTypesParams.max;
  },
});

Template.graphEditColumns.events({
  'submit .event_createNewSeries': function (event, template) {
    stopEvent(event, template, this);

    const button = template.$(".target_submitButton");
    const prevButtonContent = deactivatebutton(button);

    const graphTypesParams = GraphConfig.getGraphType(template.data.graph.graphType);
    if (graphTypesParams) {
      const seriesDescr = graphTypesParams.series;
      const serieObject = {
        graphId: template.data.graph._id,
        appId: template.data.graph.appId,
        orgId: template.data.graph.orgId,
        key: event.target.seriesName.value,
        cache: event.target.dataCacheType.value,
        src: {}
      };

      for (let i = 0; i < seriesDescr.length; i++) {
        serieObject.src[seriesDescr[i].code] = event.target["series_" + seriesDescr[i].code].value;
      }

      Meteor.callWithLock("createGraphSerie", serieObject, (error, result) => {
        processError(error,82);
        reactivatebutton(button, prevButtonContent);
        if (typeof template.$('.event_createNewSeries')[0] != "undefined")
          template.$('.event_createNewSeries')[0].reset();
      });
    }
  },
});

Template.graphEditSerieOfGraph.helpers({
  serieSourcesFormat: function (serie, graphType, app) {
    const graphTypesParams = GraphConfig.getGraphType(graphType);
    if (graphTypesParams) {
      const sourcesNames = [];
      for (let i = 0; i < graphTypesParams.series.length ; i++) {
        const metaType = SystemFields.getMetaType(serie.src[graphTypesParams.series[i].code]);
        if(metaType){
          sourcesNames.push(Locale.translate("graph_series_"+graphTypesParams.series[i].code) + ": <i>" + metaType.name + "</i>");
        }else{
          const seriesType = Types.findOne({ _id: serie.src[graphTypesParams.series[i].code] });
          if(seriesType){
            sourcesNames.push(Locale.translate("graph_series_"+graphTypesParams.series[i].code) + ": <i>" + Locale.field(seriesType, 'name', app) + "</i>");
          }
        }
      }
      return sourcesNames.join(" – ");
    }
  },
  cachingLanguageKey: function(cacheType){
    switch(cacheType){
      case 'cacle':   return 'graph_static_all';  break;
      case 'page':    return 'graph_static_page'; break;
      case 'dynamic':
      default:        return 'graph_dynamic';     break;
    }

  }
});

Template.graphEditSerieOfGraph.events({
  'click .event_deleteSerie': function (event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("removeGraphSerie", template.data.serie._id, processErrorLoc(83));
  },
});

Template.graphEditSelect.helpers({
  columnsOfType: function (columnsIds, typesCodes) {
    if (columnsIds && typesCodes && _.isArray(columnsIds) && _.isArray(typesCodes)){
      SimLog.findIn(columnsIds, typesCodes);
      return Types.find({ _id: { $in: columnsIds }, as: { $in: typesCodes } }, { fields: { _id: 1, i18n: 1, appId: 1, order: 1 }, sort: { order: 1 } });
    }
  },
});

Template.graphEditSelect.events({
  'change .event_selectColumns': function (event, template) {
    stopEvent(event, template, this);
    // let value = template.$(event.target).val();
    // if(value){
    //   if(!_.isArray(value)) value = [value];
    //   if(value.length > template.data.serie.max) value = _.last(value, template.data.serie.max);
    // } else value = [];
    //  if(!_.isEqual(template.data.graph.series[template.data.serie.code]), value){
    //    const newGraphSeries = template.data.graph.series;
    //    newGraphSeries[template.data.serie.code] = value;
    //    Meteor.callWithLock("updateSetting","graph", template.data.graph._id, "series", newGraphSeries, processErrorLoc(84));
    //  }
  },
});
