import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Quotas } from '/imports/tools/quotas/';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import '/imports/security/client/noaccess.js';
import '/imports/tools/uploadZone/client/uploadZone.js';
import './editworkspaceprofile.html';

//console.log("LOAD editworkspaceprofile.js");

Template.editworkspaceprofile.helpers({
  uploadArguments: function(workspace) {
    const wsId = workspace._id;
    return {
      slingshotDirective: "workspaceIcon",
      authorizationContext: {wsId: wsId},
      visual: "discreet",
      thumbnail: { quality: 0.5, size: "300x300"},
      compressImage: { quality: 0.5, size: "2500x1600"},
      afterUpload(details) {
        Meteor.callWithLock("updateWorkspaceIcon", wsId, details, async (error) => {
          if (!processError(error,355)) {
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('ws_icon_updated'), Locale.translate('ws_icon_updated_title'));
          }
        });
      }
    };
  }
});

Template.editworkspaceprofile.events({
  'focus/blur/change/input .event_changeWorkspaceName': throttleInput(function changeWorkspaceName(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateWorkspaceName", template.data.workspace._id, event.target.value, function(error, urlid){
      if(!processError(error, 420)){
        Router.setParams({wsUrlId: urlid});
      }
    });
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_workspaceValueChanged': throttleInput(function(event, template){
    stopEvent(event, template, this);
    if(template.data.workspace[event.target.attributes["dbfield"].value] != event.target.value)
      Meteor.callWithLock("updateSetting","workspace", template.data.workspace._id, event.target.attributes["dbfield"].value, event.target.value, processErrorLoc(356));
  }, {focus: lockField, blur: unlockField}),
  'click .event_deleteIcon': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateWorkspaceIcon", template.data.workspace._id, null, processErrorLoc(357));
  },
  'change .event_toggleWhitelabel': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting","workspace", template.data.workspace._id, "wl", !template.data.workspace.wl, processErrorLoc(358));
  },
  'click .event_deleteWorkspace': async function(event, template){
    stopEvent(event, template, this);
    const wsId = template.data.workspace._id;
    const confirmation = template.data.workspace.name && template.$('#deleteorgconfirm').val() || "";
    if(confirmation == template.data.workspace.name || !template.data.workspace.name && confirmation == ""){
      new Confirmation({
        message: Locale.translate('ws_delete_confirm'),
        title: Locale.translate('ws_delete_confirm_title'),
        cancelText: Locale.translate('button_cancel'),
        okText: Locale.translate('button_delete'),
        success: false // whether the button should be green or red
      }, function (result) {
        if(result){
          Meteor.callWithLock("deleteWorkspace", wsId, async function(error){
            if(!processError(error,359)){
              Router.go("/w/");
              const {default: toastr} = await import('/imports/tools/client/toastr.js');
              toastr.success(Locale.translate('ws_deleted'), Locale.translate('ws_deleted_title'));
            }
          });
        }
      });
    }else{
      const {default: toastr} = await import('/imports/tools/client/toastr.js');
      if(!confirmation || s.isBlank(confirmation)){
        toastr.warning(Locale.translate('ws_type_in_name'));
      }else{
        toastr.warning(Locale.translate('ws_name_does_not_match'));
      }
    }
  },
});
