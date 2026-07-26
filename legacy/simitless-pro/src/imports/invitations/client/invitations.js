import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Invitations } from '/imports/database/collections/invitations.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/security/client/checklogged.js';
import '/imports/components/client/spinner.js';
import './invitations.html';
import './invitations.css';
import '/imports/style/animate.css';
import '/imports/style/tiled-wall.css';

//console.log("LOAD invitations.js");

Template.invitations.onCreated(function () {
  this.autorun(() => {
    this.subscription = this.subscribe("invitations");
  });
});

Template.invitations.helpers({
  getInvitations: function() {
    return Invitations.find({},{ sort: { date: -1 } });
  },
});

Template.invitations.events({
  'submit .event_reclaimInvitation': async function(event, template){
    stopEvent(event, template, this);
    const key = event.target.code.value;

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt({
      size: 'small',
      title: Locale.translate('invite_please_specify_email'),
      backdrop: undefined,
      callback: (email) => {
        if(email){
          Meteor.callWithLock("acceptInvitation", email.trim().toLowerCase(), key, async (error, urlRedirect) => {
            processError(error,218);
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            if(!error && urlRedirect){
              toastr.success(Locale.translate('invite_applied_to_account'));
              event.target.reset();
              if(urlRedirect.startsWith('/')) Router.go(urlRedirect);
              else Router.go("/invitations");
            }else{
              toastr.warning(Locale.translate('invite_none_with_code'));
            }
          });
        }
      }
    });
  },
});

Template.invitationEnveloppe.events({
  "click .event_acceptInvitation": function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("acceptInvitation", template.data.invitation.email, template.data.invitation.key, async function(error, urlRedirect){
      if(!processError(error,219) && urlRedirect){
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success(Locale.translate('invite_applied_to_account'));
        if(urlRedirect.startsWith('/')) Router.go(urlRedirect);
        else Router.go("/invitations");
      }
    });
  },
  "click .event_rejectInvitation": function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("rejectInvitation", template.data.invitation.email, template.data.invitation.key, async function(error, result){
      processError(error,220);
      if(!error){
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success(Locale.translate('invite_dismissed'));
      }
    });
  },
});
