import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import '/imports/tools/client/templateImport/';
import '/imports/data/input/client/templates/searchedData.js';
import { GRAPHLIMIT } from '/imports/data/export/dataOut.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/app/client/appaccess.js';
import '/imports/components/client/loadingSentence.js';
import './graphEdit.html';
import '/imports/style/boardProgressCircles.css';

//console.log("LOAD graphEdit.js");

Template.graphEditLoader.onCreated(function(){
  // this.autorun(()=>{
  //   const context = Template.currentData();
    if(this.data && this.data.graphId || Router.getParam("graphId")){
      Meteor.subscribeTemplate(this, "graph.details", (this.data && this.data.graphId)? this.data.graphId: Router.getParam("graphId"));
    }
  // });

  this.autorun(() => {
    const context = Template.currentData();
    const graph = Graphs.findOne({_id: (context && context.graphId)? context.graphId : Router.getParam("graphId")});
    if(graph){
      if (graph.typeId) {
        this.graphType = this.subscribe("type.subTypes.details", graph.typeId);

        const type = Types.findOne({_id: graph.typeId}, {fields: {prts: 1}});
        if (graph.parentId && type.prts && type.prts.length > 0) {
          this.graphRecord = this.subscribe("data.details", type.prts[type.prts.length-1], graph.parentId);
        }
      }
      if(graph.appId){
        this.dashboards = this.subscribe("dash.list", graph.appId, null, null, null);
      }
    }
  });

});


Template.graphEditLoader.helpers({
  graphData: function(graphId){
    if(graphId || Router.getParam("graphId"))
      return Graphs.findOne({_id: graphId || Router.getParam("graphId")});
  },
  getSeries: function(graph){
    return GraphSeries.find({ graphId: graph._id });
  },
  getTab: function(tab, graph){
    if(tab){
      return tab;
    }else{
      const route = Router.getRouteName();
      switch(route){
        case "graphIdEditContext": return "context";
        case "graphIdEditSelect": return "select";
        case "graphIdEditVisual": return "visual";
        case "graphIdEditSeries": return "series";
        case "graphIdEditSettings": return "settings";
        case "graphIdEditUse": return "use";
        default: break;
      }
      if(!graph.typeId){
        return "context";
      }else if(!(graph.columns && graph.columns.length >0)){
        return "select";
      }else if(!graph.graphType){
        return "visual";
      }else if(GraphSeries.find({graphId: graph._id}).count() <= 0){
        return "series";
      }else if(!graph.title){
        return "settings";
      }else{
        return "use";
      }
    }
  }
});


function isDisabledTab(tabId, graph, series){
  if(graph && series){
    switch(tabId){
      case "context": return false;
      case "select": return   !graph.typeId;
      case "visual": return   !(graph.typeId && graph.columns && graph.columns.length >0);
      case "series": return   !(graph.typeId && graph.columns && graph.columns.length >0 && graph.graphType);
      case "settings": return !(graph.typeId && graph.columns && graph.columns.length >0 && graph.graphType && series.count() > 0);
      case "use": return      !(graph.typeId && graph.columns && graph.columns.length >0 && graph.graphType && series.count() > 0 && graph.title && graph.title.length >0);
      default: return true;
    }
  }else{
    return true;
  }
}

Template.graphEditTabs.helpers({
  disabledTab: isDisabledTab,
});

Template.graphEditTabs.events({
  'click .disabled': function(event, template){
    stopEvent(event, template, this);
  },
});

Template.graphEdit.helpers({
  searchize: function(graph){
    const search = _.extend({},graph,{
      update: (field, values) => {
        Meteor.callWithLock("updateSetting","graph", graph._id, field, values, processErrorLoc(77));
      }
    });

    if(_.isEmpty(search.sort))
      search.sort = FilterTools.defaultSortFilter; // default sort in case it's missing from graph

    return search;
  },
  graphLimit: function(){
    return GRAPHLIMIT;
  },
  ensureObjectTable: function(type){
    return _.extend({as: "table"}, type);
  },
  disabledTab: isDisabledTab,
  previousTab: function(tabId){
    switch(tabId){
      case "context": return "";
      case "select": return "context" ;
      case "visual": return "select";
      case "series": return "visual";
      case "settings": return "series";
      case "use": return "settings";
      default: return "";
    }
  },
  nextTab: function(tabId){
    switch(tabId){
      case "context": return "select";
      case "select": return "visual" ;
      case "visual": return "series";
      case "series": return "settings";
      case "settings": return "use";
      case "use": return "";
      default: return "";
    }
  },
});

Template.graphEdit.events({
  'click .event_deleteGraph': function (event, template) {
    stopEvent(event, template, this);

    new Confirmation({
      message: (template.data.graph.title)? Locale.translate('graph_delete_confirm_with_title', {title: template.data.graph.title}): Locale.translate('graph_delete_confirm'),
      title: Locale.translate('graph_delete_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, (valid)=>{
      if(valid){
        Meteor.callWithLock("removeGraph", template.data.graph._id, processErrorLoc(78));
        Router.go("/a/" + template.data.app.urlid + "/graph");
      }
    });
  },
});
