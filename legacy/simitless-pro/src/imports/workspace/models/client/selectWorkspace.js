import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { AppViewsConfig } from '/imports/app/viewsSettings.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import Users from '/imports/tools/users.js';
import '/imports/tools/client/accordionToggler/';
// import bootbox from 'bootbox';
import './selectWorkspace.html';
import '/imports/style/imageEffects.css';

Template.selectWorkspace.events({
  'click .event_selectWorkspace'(event, template) {
    stopEvent(event, template, this);
    if (this.workspace._id) {
      template.data.selectedWorkspace(this.workspace._id);
    }
  },
  async 'click .event_newWorkspace'(event, template) {
    stopEvent(event, template, this);
    // CREATE WORKSPACE WITH A BLANK NAME instead of series of questions that confuse users
    const newWorkspaceId = await Meteor.callWithLockAsync('createWorkspace', null, Locale.getLanguage());
    if (newWorkspaceId) {
      template.data.selectedWorkspace(newWorkspaceId);
    }
  },
});
