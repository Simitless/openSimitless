import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Workflows } from '/imports/database/collections/workflows.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/app/client/appaccess.js';
import './workflowList.html';
import './workflowList.css';

//console.log("LOAD workflowList.js");

Template.workflowAppList.onCreated(function(){
  this.skip = new ReactiveVar(0);
  this.limit = new ReactiveVar(50);

  // subscribe to necessary things
  this.autorun(() => {
    const context = Template.currentData();
    Meteor.subscribeTemplate(this, "workflow.list", (context && context.appId)? context.appId: Router.getParam("appUrlId"), this.skip.get(), this.limit.get());
  });

});

Template.workflowAppList.helpers({
  workflowsFromApp: function(appId){
    return Workflows.find({appId: appId});
  },
  hasMoreWorkflows: function(appId){
    return Workflows.find({appId: appId}).count() >= Template.instance().limit.get(); //TODO make that better, simplified version here. => pagination?
  },
});

Template.workflowAppList.events({
  'click .event_loadMoreWorkflows': function(event, template){
    stopEvent(event, template, this);
    template.limit.inc(50);
  },
  'click .event_createWorkflow': function(event, template){
    stopEvent(event, template, this);

    const button = template.$(".event_createWorkflow");
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("createWorkflow", {appId: this.app._id, orgId: this.app.orgId},
      (error,result) => {
        processError(error,345);
        if(!error){
          Router.go("/a/"+ this.app.urlid +"/workflow/"+result+"/edit");
        }else{
          reactivatebutton(button, prevButtonContent);
        }
      }
    );
  }
});
