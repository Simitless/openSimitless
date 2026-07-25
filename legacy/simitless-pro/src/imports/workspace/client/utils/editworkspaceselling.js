import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Quotas } from '/imports/tools/quotas/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { deactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Users from '/imports/tools/users.js';
import '/imports/security/client/noaccess.js';
import '/imports/security/client/checklogged.js';
import './editworkspaceselling.html';

//console.log("LOAD editworkspaceselling.js");

Template.editworkspaceselling.events({
  'click .event_unlinkStripe': async function(event, template){
    stopEvent(event, template, this);
    const workspace = template.data.workspace;
    const confirmString = Locale.translate('ws_confirm_shutting_down_stripe', {workspace_name: workspace.name || Locale.translate('ws_name_placeholder')});

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt(Locale.translate('ws_prompt_confirm_shutting_down_stripe', {confirmString: confirmString}), function(result) {
      if(result == confirmString){
        Meteor.callWithLock("stripeDeauthorize", workspace._id, function(error, result){
          processError(error,360);
          bootbox.dialog({
            message: (result)? Locale.translate('ws_account_unlinked') : Locale.translate('ws_account_not_unlinked') + (error)?"<small>("+error+")</small>":'',
            title: Locale.translate('ws_disconnecting_from_stripe'),
            backdrop: undefined,
          });
        });
      }else if(result){
        bootbox.dialog({
          message: Locale.translate('ws_stripe_account_cannot_be_unlinked'),
          title: Locale.translate('ws_stripe_account_remains'),
          backdrop: undefined,
        });
      }
    });
  },
  'click .event_indicateLoading': function(event, template){
    deactivatebutton(template.$(".event_indicateLoading"));
  }
});
