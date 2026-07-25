import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import Users from '/imports/tools/users.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import '/imports/tools/client/templateImport/';
import '/imports/app/client/appaccess.js';
import '/imports/components/client/loadingSentence.js';
import './graphView.html';

//console.log("LOAD graphView.js");

Template.graphViewLoader.onCreated(function(){
  // this.autorun(()=>{
    // const context = Template.currentData();
    if(this.data && this.data.graphId || Router.getParam("graphId")){
      Meteor.subscribeTemplate(this, "graph.details", (this.data && this.data.graphId)? this.data.graphId: Router.getParam("graphId"));
    }
  // });
});

Template.graphViewLoader.helpers({
  graphData: function(graphId){
    return Graphs.findOne({_id: (graphId)? graphId: Router.getParam("graphId")});
  },
  seriesData: function(graphId){
    return GraphSeries.find({ graphId: graphId });
  },
});
