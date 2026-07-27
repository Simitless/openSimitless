import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
// import { Dashboards } from '/imports/database/collections/dashboards.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import { Landings } from '/imports/database/collections/landings.js';
import './workflowEditUse.html';

//console.log("LOAD workflowEditUse.js");

Template.workflowEditUse.helpers({
  // appDashboards: function(appId){
  //   return Dashboards.find({appId: appId});
  // },
  // landingPageWorkflow: function(appId){
  //   const landing = Landings.findOne({appId: appId});
  //   return landing && landing.workflow;
  // }
});

Template.workflowEditUse.events({
  'click .event_activateWorkflow': function (event, template) {
    stopEvent(event, template, this);
    //TODO validate structure before activation
    Meteor.callWithLock("updateSetting","workflow",  template.data.workflow._id, "active", ! template.data.workflow.active, processErrorLoc(344));
  },
  // "click .event_toggleAddWorkflowToLanding": function(event, template){
  //   stopEvent(event, template, this);
  //   const landing = Landings.findOne({ appId: template.data.app._id });
  //   if(landing && landing.workflow){
  //     Meteor.callWithLock("updateSetting","landing",  landing._id, "workflow", null, processError);
  //   }else{
  //     Meteor.callWithLock("updateSetting","landing",  landing._id, "workflow", template.data.workflow._id, processError);
  //   }
  // }
});
