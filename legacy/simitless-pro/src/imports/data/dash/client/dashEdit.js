import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import Users from '/imports/tools/users.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/templateImport/';
import '/imports/app/client/appaccess.js';
import '/imports/components/client/loadingSentence.js';
import './dashEdit.html';

//console.log("LOAD dashEdit.js");

Template.dashEditLoader.onCreated(function () {
  // this.autorun(()=>{
  //   const context = Template.currentData();
    if(this.data && this.data.dashId || Router.getParam("dashId")){
      Meteor.subscribeTemplate(this, "dash.details", this.data && this.data.dashId || Router.getParam("dashId"));
    }
  // });
});

Template.dashEditLoader.helpers({
  dashData: function(dashId){
    return Dashboards.findOne({_id: (dashId)? dashId: Router.getParam("dashId")});
  }
});

Template.dashEdit.onCreated(function(){
  this.skip = new ReactiveVar(0);
  this.limit = new ReactiveVar(20);

  // subscribe to necessary things
  this.autorun(() => {
    this.graphListPublication = this.subscribe("graph.list", Template.currentData().app._id, this.skip.get(), this.limit.get());
  });

});

Template.dashEdit.helpers({
  graphFromDash: function(dash){
    if(_.isArray(dash.graphs)){
      SimLog.findIn(dash.graphs);
      return _.sortBy(Graphs.find({_id: {$in: dash.graphs}}).fetch(), (g) => {
        return dash.graphs.indexOf(g._id);
      });
    }
  },
  graphsNotInDash: function(dash){
    if(_.isArray(dash.graphs))
      return Graphs.find({appId: dash.appId, _id: {$nin: dash.graphs}}, {sort: [["on",-1]]});
    else return Graphs.find({appId: dash.appId}, {sort: [["on",-1]]});
  },
  hasMoreGraphs: function(dash){
    return Graphs.find({appId: dash.appId}).count() >= Template.instance().limit.get(); //TODO make that better, simplified version here. => pagination?
  },
  graphListPublicationLoaded: function(){
    return Template.instance().graphListPublication.ready();
  },
  seriesFromGraphId: function(graphId){
    return GraphSeries.find({ graphId: graphId });
  },
});

Template.dashEdit.events({
  "focus/blur/change/input .event_editDashName": throttleInput(function editDashName(event, template){
    //TODO update to multi language
    Meteor.callWithLock("updateSetting", "dashboard", template.data.dash._id, 'name', event.target.value, processErrorLoc(67));
  }, {focus: lockField, blur: unlockField}),
  'click .event_loadMoreGraphs': function(event, template){
    stopEvent(event, template, this);
    template.limit.inc(50);
  },
  'click .event_deleteDash': function(event, template){
    stopEvent(event, template, this);
    var dash = template.data.dash;

    new Confirmation({
      message: Locale.translate('dash_delete_confirm', {name: template.data.dash.name}),
      title: Locale.translate('dash_delete_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, (result)=>{
      if (result) {
        Meteor.callWithLock("removeDash", template.data.dash._id, (error) => {
          if(!processError(error,68))
            Router.go("/a/"+template.data.app.urlid+"/dashboard");
        });
      }
    });
  },
  'click .event_createGraph': function (event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_createGraph");
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("createGraph", { appId: template.data.app._id, orgId: template.data.app.orgId },
      (error, result) => {
        if (!processError(error,70)) {
          Router.go("/a/" + template.data.app.urlid + "/graph/" + result + "/edit");
          Meteor.callWithLock("addSetting", "dashboard", template.data.dash._id, "graphs", result, processErrorLoc(69));
        } else {
          reactivatebutton(button, prevButtonContent);
        }
      }
    );
  }
});

Template.graphDashEdit.events({
  'click .event_removeGraphFromDash': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("removeSetting", "dashboard", template.data.dash._id, "graphs", template.data.graph._id, processErrorLoc(71));
  }
});


Template.addGraphToDash.events({
  'click .event_addGraphToDash': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("addSetting", "dashboard", template.data.dash._id, "graphs", template.data.graph._id, processErrorLoc(72));
  }
});
