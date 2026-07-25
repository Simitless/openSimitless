import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Applications } from '/imports/database/collections/applications.js';
import { Workflows, WorkflowSteps } from '/imports/database/collections/workflows.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/templateImport/';
import '/imports/app/client/appaccess.js';
import '/imports/components/client/loadingSentence.js';
import './workflowEdit.html';
import '/imports/style/boardProgressCircles.css';

//console.log("LOAD workflowEdit.js");

Template.workflowEditLoader.onCreated(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    if(context && context.workflowId || Router.getParam("workflowId")){
      this.subscription = this.subscribe("workflow.details.edit", (context && context.workflowId) ? context.workflowId : Router.getParam("workflowId"));
    }
  });
});


Template.workflowEditLoader.helpers({
  workflowData: function(workflowId){
    if(workflowId || Router.getParam("workflowId"))
      return Workflows.findOne({_id: workflowId || Router.getParam("workflowId")});
  },
  getSteps: function(workflow){
    if(workflow && workflow._id)
      return WorkflowSteps.find({ wfId: workflow._id }).fetch();
  },
  getTab: function(workflow){
    const editParam = Router.getQueryParam("edit");
    const route = (editParam && editParam.split('.')[1]) || null; // usual query format is workflow.STEP[].stepid]
    switch(route){
      case "steps": return "steps";
      case "settings": return "settings";
      case "use": return "use";
      default: // no "." in the query
        if(workflow && WorkflowSteps.find({wfId: workflow._id}).count() <= 0){
          return "steps";
        }else if(workflow && !workflow.name){
          return "settings";
        }else{
          return "use";
        }
    }
  }
});

Template.workflowEditLoader.onRendered(function(){
  this.$('.slide-panel').addClass('slide-in');
  // this.$('.slide-panel-overlay').addClass('slide-in');
});

Template.workflowEditLoader.events({
  'click .event_dismissEditDrawer': function(event, template){
    stopEvent(event, template, this);
    template.$('.slide-in').removeClass('slide-in');
    Meteor.setTimeout(()=>{
      Router.setQueryParam({edit: null});
    }, 150);
  },
  'click .event_expandEditDrawer': function(event, template){
    stopEvent(event, template, this);
    if(template.expanded){
      template.$('.slide-panel-fullscreen').removeClass('slide-panel-fullscreen');
      template.$('.event_expandEditDrawer').removeClass('active');
      template.expanded = false;
    }else{
      template.$('.slide-panel').addClass('slide-panel-fullscreen');
      template.$('.event_expandEditDrawer').addClass('active');
      template.expanded = true;
    }
  }
});




function isDisabledTab(tabId, workflow, steps){
  if(workflow && steps){
    switch(tabId){
      case "steps": return false;
      case "settings": return !(steps.length > 0);
      case "use": return      !(steps.length > 0  &&  workflow.name && workflow.name.length >0);
      default: return true;
    }
  }else{
    return true;
  }
}

Template.workflowEditTabs.helpers({
  disabledTab: isDisabledTab,
});

Template.workflowEditTabs.events({
  'click .disabled': function(event, template){
    stopEvent(event, template, this);
  },
});

Template.workflowEdit.helpers({
  disabledTab: isDisabledTab,
  previousTab: function(tabId){
    switch(tabId){
      case "steps": return "";
      case "settings": return "steps";
      case "use": return "settings";
      default: return "";
    }
  },
  nextTab: function(tabId){
    switch(tabId){
      case "steps": return "settings";
      case "settings": return "use";
      case "use": return "";
      default: return "";
    }
  },
});

Template.workflowEdit.events({
  'click .event_deleteWorkflow': function (event, template) {
    stopEvent(event, template, this);
    const workflow = template.data.workflow;
    const app =  template.data.app;

    new Confirmation({
      message: Locale.translate('wf_delete_workflow_confirm', {workflow_name: workflow.name || ""}),
      title: Locale.translate('wf_delete_workflow_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, (valid)=>{
      if(valid){
        Meteor.callWithLock("removeWorkflow", workflow._id, processErrorLoc(324));
        Router.go("/a/" + app.urlid + "/workflow");
      }
    });
  },
});
