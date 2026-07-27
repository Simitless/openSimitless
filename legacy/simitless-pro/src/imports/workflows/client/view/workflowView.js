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
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/tools/client/transition/transition.js';
import '/imports/tools/client/templateImport/';
import '/imports/components/client/loadingSentence.js';
import '/imports/app/client/appaccess.js';
import './workflowView.html';

//console.log("LOAD workflowView.js");

Template.workflowViewLoader.onCreated(function(){
  this.skip = new ReactiveVar(0);
  this.limit = new ReactiveVar(20);

  this.autorun(()=>{
    Meteor.subscribeTemplate(this, "workflow.details", Router.getParam("workflowId"), this.skip.get(), this.limit.get());
  });
});

Template.workflowViewLoader.helpers({
  workflowData: function(workflowId){
    return Workflows.findOne({_id: (workflowId)? workflowId: Router.getParam("workflowId")});
  },
  stepsData: function(workflowId){
    return WorkflowSteps.find({ wfId: workflowId }).fetch();
  },
  workflowRuns: function(workflowId){
    const runs = WorkflowRun.find({wfId: workflowId}, {sort: {on: -1}}).fetch();
        //TODO make that better, simplified version here. => pagination?
    runs.hasMore = WorkflowRun.find({wfId: workflowId}).count() >= Template.instance().limit.get();
    runs.loadMore = function(){
      if(runs.hasMore){
        Template.instance().limit.inc(20);
      }
    };
    return runs;
  },
});


Template.workflowView.onCreated(function(){
  this.showWorkflow = new ReactiveVar(false);
  this.autorun(() => {
    const data = Template.currentData();
    if(data && data.app)
      this.showWorkflow.set(SystemRoles.hasRight('view', 'workflow', data.app._id, Meteor.user(), 249))
  });
});

Template.workflowView.helpers({
  canBeLaunchedManually: function(workflow){
    return !! _.findWhere(workflow.trigger, {type: "manual"});
  },
});

Template.workflowView.events({
  'click .event_runWorkflow': function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_runWorkflow");
    const prevButtonContent = deactivatebutton(button);
    Meteor.callWithLock("runWorkflow", template.data.workflow._id, function(error, result){
      processError(error,346);
      if(result && !error){
        Router.go("/a/"+template.data.app.urlid+"/workflow/"+template.data.workflow._id+"/run/"+result);
      }else{
        reactivatebutton(button, prevButtonContent);
      }
    });
  },
  'click .event_loadMoreWorkflowRuns': function(event, template){
    stopEvent(event, template, this);
    template.runs.loadMore();
  },
  'click .event_toggleShowWorkflow': function(event, template){
    stopEvent(event, template, this);
    template.showWorkflow.toggle();
  },
});


Template.workflowViewOne.events({
  'click .event_cancelRun': function(event, template){
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('wf_cancel_workflow_run_confirm'),
      title: Locale.translate('wf_cancel_workflow_run_confirm_title'),
      cancelText: Locale.translate('wf_cancel_workflow_run_confirm_dont'),
      okText: Locale.translate('wf_cancel_workflow_run_confirm_do'),
      success: false // whether the button should be green or red
    }, function (result) {
      if (result) {
        Meteor.callWithLock("cancelWorkflowRun", template.data.run._id, processErrorLoc(347));
      }
    });
  },
});
