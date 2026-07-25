import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Applications } from '/imports/database/collections/applications.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/templateImport/';
import './workspaceapplications.js';
import './workspacemain.html';

//console.log("LOAD workspacemain.js");

// Template.workspacemain.onCreated(function(){
// 	this.autorun(()=>{
//     if(!Router.getParam("wsUrlId")){
//       const context = Template.currentData();
//       const wsId = context.workspace && context.workspace._id; // in case the urlid is in the url, the parent template already subscribed.
//       if(wsId) this.subscription = this.subscribe("workspace.view", wsId);
//     }
// 	});
// });

Template.workspacemain.helpers({
  isOfficialContact: function(workspace){
    return workspace.billUsr == Meteor.userId() || SystemRoles.hasRight('rights', 'org', workspace._id, Meteor.user(), 379);
  },
});


Template.workspacemain.events({
  'click .event_leaveWorkspace': function(event, template){
    stopEvent(event, template, this);
    const wsId = template.data.workspace._id;
    new Confirmation({
      message: Locale.translate('ws_leave_ws_confirm'),
      title: Locale.translate('ws_leave_confirm_title'),
      cancelText: Locale.translate('ws_leave_confirm_dont'),
      okText: Locale.translate('ws_leave_confirm_do'),
      success: false // whether the button should be green or red
    }, function (result) {
      if (result) {
        Meteor.callWithLock("leaveWorkspace", wsId, processErrorLoc(354));
      }
    });
  },
  'click .event_adminCannotLeave': function(event, template){
    stopEvent(event, template, this);
    import('/imports/tools/client/popups/').then(async ({ Popups })=>{
      await Popups.adminCannotLeave({wsUrlId: this.urlid});
    });
  },
});
