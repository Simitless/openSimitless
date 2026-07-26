import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Workflows, WorkflowSteps, WorkflowRun } from '/imports/database/collections/workflows.js';
import { WorkflowConfig } from '/imports/workflows/workflowConfig.js';
import Users from '/imports/tools/users.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import '/imports/tools/client/transition/transition.js';
import '/imports/components/client/loadingSentence.js';
import '/imports/tools/client/templateImport/';
import '/imports/app/client/appaccess.js';
import './workflowRun.html';

//console.log("LOAD workflowRun.js");

Template.workflowRunLoader.onCreated(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    if((context && context.wfRunId) || Router.getParam("wfRunId"))
      Meteor.subscribeTemplate(this, "workflow.run", (context && context.wfRunId)? context.wfRunId: Router.getParam("wfRunId"));
  });
});

Template.workflowRunLoader.helpers({
  getWorkflowData: function(workflowId){
    return Workflows.findOne({_id: (workflowId)? workflowId: Router.getParam("workflowId")});
  },
  getWorkflowRun: function(wfRunId){
    return WorkflowRun.findOne({_id: (wfRunId)? wfRunId: Router.getParam("wfRunId")});
  },
  stepsData: function(workflowId){
    return WorkflowSteps.find({ wfId: workflowId }).fetch();
  },
  getCurrentStep: function(steps, run, workflow){
    return _.findWhere(steps, {_id: run.currStep});
  }
});

Template.workflowRun.onCreated(function(){
  this.showWorkflow = new ReactiveVar(false);
  this.autorun(() => {
    const data = Template.currentData();
    if(data && data.app)
      this.showWorkflow.set(SystemRoles.hasRight('view', 'workflow', data.app._id, Meteor.user(), 248))
  });
});

Template.workflowRun.events({
  'click .event_goToNext': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("runWorkflowNextSteps", template.data.run._id);
  },
  'click .event_toggleShowWorkflow': function(event, template){
    stopEvent(event, template, this);
    template.showWorkflow.toggle();
  },
});
