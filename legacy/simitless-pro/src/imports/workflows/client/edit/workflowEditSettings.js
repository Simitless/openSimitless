import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import Users from '/imports/tools/users.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import './workflowEditSteps.css';
import './workflowEditSettings.html';

Template.workflowEditSettings.events({
  "focus/blur/change/input .event_editWorkflowName": throttleInput(function editWorkflowName(event, template) {
    stopEvent(event, template, this);
    //TODO update to multi language
    Meteor.callWithLock("updateSetting", "workflow", template.data.workflow._id, 'name', event.target.value, processErrorLoc(325));
  }, {focus: lockField, blur: unlockField}),
  "click .event_toggleStructVisible": function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "workflow", template.data.workflow._id, "structVisible", !template.data.workflow.structVisible, processErrorLoc(326));
  },
});
