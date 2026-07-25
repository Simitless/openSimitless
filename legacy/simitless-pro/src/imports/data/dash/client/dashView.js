import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import Users from '/imports/tools/users.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import '/imports/tools/client/templateImport/';
import '/imports/app/client/appaccess.js';
import '/imports/components/client/loadingSentence.js';
import './dashView.html';

//console.log("LOAD dashView.js");

Template.dashViewLoader.onCreated(function () {
  // this.autorun(()=>{
  //   const context = Template.currentData();
    if(this.data && this.data.dashId || Router.getParam("dashId")){
      Meteor.subscribeTemplate(this, "dash.details", this.data && this.data.dashId || Router.getParam("dashId"));
    }
  // });
});

Template.dashViewLoader.helpers({
  dashData: function(dashId){
    return Dashboards.findOne({_id: (dashId)? dashId: Router.getParam("dashId")});
  }
});

Template.dashView.helpers({
  graphFromDash: function(dash){
    if(dash && _.isArray(dash.graphs)){
      SimLog.findIn(dash.graphs);
      return _.sortBy(Graphs.find({_id: {$in: dash.graphs}}).fetch(), (g) => {
        return dash.graphs.indexOf(g._id);
      });
    }
  },
  seriesFromGraphId: function(graphId){
    return GraphSeries.find({ graphId: graphId });
  },
});
