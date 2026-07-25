import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { RolesFunctions } from '/imports/security/methodsRolesUsers.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { RegexpValidate } from '/imports/tools/regexpValidate.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { Workflows } from '/imports/database/collections/workflows.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { Invitations } from '/imports/database/collections/invitations.js';
import { Applications } from '/imports/database/collections/applications.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Random } from 'meteor/random';
import Confirmation from '/imports/tools/client/confirmation/';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/security/methodsBillingUser.js'; // for latency compensations
import '/imports/tools/client/accordionToggler/';
import './noaccess.js';
import './checklogged.js';
import './detailsRights.js';
import './userRights.js';
import './rightsPanel.html';
import '/imports/style/animate.css';

//console.log("LOAD rightsPanel.js");

function mainObjectFromObject(object, objectType){
  return (objectType == "workspace" && object) ||
    (objectType == "application" && object) ||
    (objectType == "type" && Applications.findOne({_id: object.appId})) ||
    (objectType == "data" && Applications.findOne({_id: Types.findOne({_id: object.typeId}).appId})) ||
    (objectType == "product" && Applications.findOne({_id: object.appId}));
}

Template.rightsPanel.helpers({
  rightsId: function(object, objectType){
    return (objectType == "workspace" && object._id) ||
      (objectType == "application" && object._id) ||
      (objectType == "type" && object.appId) ||
      (objectType == "data" && Types.findOne({_id: object.typeId}).appId) ||
      (objectType == "product" && object.appId)
  },
	usersContent: function(object, objectType){
    const mainObject = mainObjectFromObject(object, objectType);

    const filters = [ { ["roles." +  mainObject._id]: {$in: SystemRoles.getRoleCodesOfType(((objectType == "workspace" && "org") || (objectType == "application" && "app") || (objectType == "type" && "type") || (objectType == "data" && "data") || (objectType == "product" && "product")) )} } ];

    const mainObjHasRoles = mainObject.roleGroups && mainObject.roleGroups.map(o => o.id) || [];
    if(mainObjHasRoles && mainObjHasRoles.length > 0) filters.push({ ["roleGroup." +  mainObject._id]: {$in: mainObjHasRoles} });

    // console.log("usersContent", {filters, users: Meteor.users.find({$or: filters}).fetch()});
		return Meteor.users.find({$or: filters}).fetch(); //{ $exists: true };
	},

});

Template.rightsPanelDefault.onCreated(function () {
  const mainObject = this.data.app || this.data.object;
  this.currentRoleEdit = new ReactiveVar(mainObject && mainObject.defRoleGroup && mainObject.defRoleGroup[0] || null);
});

Template.rightsPanelDefault.helpers({
  userRightsGroup,
  mainObjectFromObject,
  mainObjectType: function(objectType){
    switch(objectType){
      case 'workspace':
                          return 'workspace'; break;
      case 'application':
      case 'type':
      case 'data':
      case 'product':
                          return 'application'; break;
    }
  },
});

Template.rightsPanelRequest.helpers({
  isInviteEnabled,
  userRequest: function(object, objectType){
    const obj = mainObjectFromObject(object, objectType);
    SimLog.findIn(obj.reqUsr);
    return (obj && obj.reqUsr) ? Meteor.users.find({ _id: { $in: obj.reqUsr } }) : null;
  },
  hasRequest: function(object, objectType){
    const obj = mainObjectFromObject(object, objectType);
    if(obj.reqUsr && obj.reqUsr.length > 0) return true;
    else if(objectType == 'workspace'){
      const apps = Applications.fromWorkspace(obj._id);
      for(let i = 0; i < apps.length; i++){
        if(apps[i].reqUsr && apps[i].reqUsr.length > 0) return true;
      }
    }
    return false;
  }
});

Template.rightsPanelInvite.helpers({
  isInviteEnabled,
  invitedUsers: function(object){
    return Invitations.find({$or:[{appId: object._id}, {orgId: object._id}]});
  },
});

Template.rightsPanel.events({
  'submit .event_addUserDirectly': function(event, template){
    stopEvent(event, template, this);
    if(event.target.newUserUsername.value){
      new Confirmation({
        message: Locale.translate('rights_has_authorisation'),
        title: Locale.translate('rights_has_authorisation_title'),
        cancelText: Locale.translate('button_cancel'),
        okText: Locale.translate('rights_has_authorisation_button'),
        success: true // whether the button should be green or red
      }, async(result) => {
        if (result) {
          const button = template.$(event.target.addButton);
          const prevButtonContent = deactivatebutton(button);
          try{
            const object = template.data.object;
            if(object.defRights && object.defRights.length > 0)
              await Meteor.callWithLockAsync("addRight", event.target.newUserUsername.value, object.defRights, object._id);
            if(object.defRoleGroup && object.defRoleGroup.length > 0)
              await Meteor.callWithLockAsync("addRole", event.target.newUserUsername.value, object.defRoleGroup, object._id);
            //in the case of an app
            if(!object.appId &&  object.orgId && object.datatypes && object.datatypes.length > 0){
              // add access to the org through defaults
              const app = object;
              const ws = Workspaces.findOne(app.orgId);
              if(ws && ws.defRights && ws.defRights.length > 0){
                try{
                  if(ws.defRights &&  ws.defRights.length > 0)
                    await Meteor.callWithLockAsync("addRight", event.target.newUserUsername.value, ws.defRights, ws._id);
                  if(ws.defRoleGroup &&  ws.defRoleGroup.length > 0)
                    await Meteor.callWithLockAsync("addRole", event.target.newUserUsername.value, ws.defRoleGroup, ws._id);
                }catch(error){
                  processError(error,381);
                }
              }

              // add overridden types as well
              const types = Types.find({appId: app._id, override: true, $or: [{defRights: {$exists: true}}, {defRoleGroup: {$exists: true}}]}, {fields: {_id: 1, appId: 1, override: 1, defRights: 1, defRoleGroup: 1}}).fetch();
              for(const type of types) {
                try{
                  if(type.defRights &&  type.defRights.length > 0)
                    await Meteor.callWithLockAsync("addRight", event.target.newUserUsername.value, type.defRights, type._id);
                  if(type.defRoleGroup &&  type.defRoleGroup.length > 0)
                    await Meteor.callWithLockAsync("addRole", event.target.newUserUsername.value, type.defRoleGroup, type._id);
                }catch(error){
                  processError(error,592);
                }
              }

              const workflows = Workflows.find({appId: app._id, override: true, $or: [{defRights: {$exists: true}}, {defRoleGroup: {$exists: true}}]}, {fields: {_id: 1, appId: 1, override: 1, defRights: 1, defRoleGroup: 1}}).fetch();
              for(const workflow of workflows) {
                try{
                  if(workflow.defRights &&  workflow.defRights.length > 0)
                    await Meteor.callWithLockAsync("addRight", event.target.newUserUsername.value, workflow.defRights, workflow._id);
                  if(workflow.defRoleGroup &&  workflow.defRoleGroup.length > 0)
                    await Meteor.callWithLockAsync("addRole", event.target.newUserUsername.value, workflow.defRoleGroup, workflow._id);
                }catch(error){
                  processError(error,593);
                }
              }

              const dashboards = Dashboards.find({appId: app._id, override: true, $or: [{defRights: {$exists: true}}, {defRoleGroup: {$exists: true}}]}, {fields: {_id: 1, appId: 1, override: 1, defRights: 1, defRoleGroup: 1}}).fetch();
              for(const dashboard of dashboards) {
                try{
                  if(dashboard.defRights &&  dashboard.defRights.length > 0)
                    await Meteor.callWithLockAsync("addRight", event.target.newUserUsername.value, dashboard.defRights, dashboard._id);
                  if(dashboard.defRoleGroup &&  dashboard.defRoleGroup.length > 0)
                    await Meteor.callWithLockAsync("addRole", event.target.newUserUsername.value, dashboard.defRoleGroup, dashboard._id);
                }catch(error){
                  processError(error, 594);
                }
              }
            }
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('rights_user_has_been_added', {username: event.target.newUserUsername.value}), Locale.translate('rights_user_added'));
            event.target.reset();

          }catch(error){
            processError(227);
          }
          reactivatebutton(button, prevButtonContent);
        }
      });
    }
  },
  'click .event_inviteNewEmail': async function(event, template){
    stopEvent(event, template, this);

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt({
      size: 'small',
      title: Locale.translate('rights_what_email_to'),
      backdrop: undefined,
      callback: async (email) => {
        if (email){
          if(RegexpValidate.email(email)){
            if(template.data.objectType == "workspace"){
              Meteor.callWithLock("inviteToWorkspace", template.data.object._id, email, {[template.data.object._id]: template.data.object.defRights}, async function(error){
                if(!processError(error,228)){
                  const {default: toastr} = await import('/imports/tools/client/toastr.js');
                  toastr.success(Locale.translate('rights_invite_sent', {
                    address: email,
                    object: template.data.object.name
                  }), Locale.translate('rights_invite_sent_title'));
                }
              });
            }else{
              const object = template.data.object;
              const rights = {};
              const roleGroup = {};

              if(template.data.object && template.data.object.defRights && template.data.object.defRights.length > 0)
                rights[template.data.object._id] = template.data.object.defRights;
              if(template.data.object && template.data.object.defRoleGroup && template.data.object.defRoleGroup.length > 0)
                roleGroup[template.data.object._id] = template.data.object.defRoleGroup;

                // add some default direct rights if no default role exist for an application
              if(template.data.objectType == "application" && !rights[template.data.object._id] && !roleGroup[template.data.object._id])
                rights[template.data.object._id] =  SystemRoles.defaults.appuser;

              // if not a type itself
              if(!object.appId && object.orgId && object.datatypes && object.datatypes.length > 0){
                // add workspace roles/rights
                const ws = Workspaces.findOne(object.orgId);
                if(ws && ws.defRoleGroup && ws.defRoleGroup.length > 0) roleGroup[ws._id] = ws.defRoleGroup;
                if(ws && ws.defRights && ws.defRights.length > 0) rights[ws._id] = ws.defRights;

                // add overridden rights/roles
                Types.find({appId: object._id, override: true}).forEach((type)=>{
                  if(type.defRights) rights[type._id] = type.defRights;
                  if(type.defRoleGroup) roleGroup[type._id] = type.defRoleGroup;
                });
              }

              Meteor.callWithLock("inviteToApplication", template.data.object._id, email, {rights, roleGroup}, async function(error){
                if(!processError(error,228)) {
                  const {default: toastr} = await import('/imports/tools/client/toastr.js');
                  toastr.success(Locale.translate('rights_invite_sent', {
                    address: email,
                    object: Locale.field(object, 'name', (!object.appId && object.orgId && object.datatypes && object) || Applications.findOne({_id: object.appId}, {fields: {lang: 1, langs: 1}}))
                  }), Locale.translate('rights_invite_sent_title'));
                }
              });
            }
          }else{
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.warning(Locale.translate('rights_address_not_valid_to_invite'), {address: email});
          }
        }
      }
    });
  },
	'click .event_adminCannotLeave': function(event, template){
		stopEvent(event, template, this);
    import('/imports/tools/client/popups/').then(async ({ Popups })=>{
      await Popups.adminCannotLeave({[(template.data.objectType == "workspace")? "wsUrlId": "appUrlId"]: template.data.object.urlid});
    });
	},
});

Template.rightsPanelUserRequest.events({
  'click .event_acceptUser': function (event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock((template.data.objectType == "workspace")? "validateJoinWorkspace": "validateJoinApplication", template.data.object._id, template.data.requester._id, processErrorLoc(229));
  },
  'click .event_rejectUser': function (event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock((template.data.objectType == "workspace")? "rejectJoinWorkspace": "rejectJoinApplication", template.data.object._id, template.data.requester._id, processErrorLoc(230));
  },
});


function userRightsGroup(objectType){
  return SystemRoles.subRightsGroupFromObjectType(objectType);
}

function isInviteEnabled(objectType){
  return (objectType == "workspace" || objectType == "application");
}

Template.rightsPanelUserInvite.onCreated(function(){
  this.showDirectRights = new ReactiveVar(false);
});

Template.rightsPanelUserInvite.helpers({
  userRightsGroup,
});


Template.rightsPanelUserInvite.events({
  'click .event_deleteInvite': function (event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock((template.data.objectType == 'workspace')? 'removeWorkspaceInvite' : 'removeApplicationInvite', template.data.object._id, template.data.invite.email, processErrorLoc(231));
  },
  'click .event_showDirectRights': function(event, template){
    stopEvent(event, template, this);
    template.showDirectRights.toggle();
  },
  'click .event_toggleInviteRole': function(event, template){
    stopEvent(event, template, this);
    if(this.userRolesKeys && this.userRolesKeys.length > 0 && !!~this.userRolesKeys.indexOf(this.group.id)){ // if has the role, remove
      Meteor.callWithLock(
        (template.data.objectType == 'workspace')? 'removeWorkspaceInvite' : 'removeApplicationInvite',
        (template.data.objectType == 'workspace')? this.invite.orgId : this.invite.appId,
        this.invite.email,
        {roleGroup: {[this.object._id]: [this.group.id]}}
      );
    }else{ // else add
      Meteor.callWithLock(
        (template.data.objectType == 'workspace')? 'inviteToWorkspace' : 'inviteToApplication',
        (template.data.objectType == 'workspace')? this.invite.orgId : this.invite.appId,
        this.invite.email,
        {roleGroup: {[this.object._id]: [this.group.id]}}
      );
    }
  },
  'click .event_toggleInviteDirect': function(event, template){
    stopEvent(event, template, this);
    if(template.data.invite.rights && template.data.invite.rights[template.data.object._id] && template.data.invite.rights[template.data.object._id].length > 0){
      // remove the rights
      template.showDirectRights.set(false);
      if(template.data.objectType == 'workspace'){
        Meteor.callWithLock('removeWorkspaceInvite', this.invite.orgId, template.data.invite.email, {rights: template.data.invite.rights}, processErrorLoc(597));
      }else if(template.data.objectType == 'application'){
        Meteor.callWithLock('removeApplicationInvite', this.invite.appId, template.data.invite.email, {rights: template.data.invite.rights}, processErrorLoc(600));
      }
    }else{
      // add the default object rights or SystemRoles.defaults.[org|app]user
      template.showDirectRights.set(true);
      if(template.data.objectType == 'workspace'){
        Meteor.callWithLock('inviteToWorkspace', this.invite.orgId, template.data.invite.email,
          {rights: { [this.invite.orgId]: (template.data.object.defRights && template.data.object.defRights.length > 0 && template.data.object.defRights) || SystemRoles.defaults.orguser,}},
          processErrorLoc(598)
        );
      }else if(template.data.objectType == 'application'){
        Meteor.callWithLock('inviteToApplication', this.invite.appId, template.data.invite.email,
          {rights: {
            [template.data.object.orgId]: SystemRoles.defaults.orguser, // for apps, add default workspace viewing rights
            [this.invite.appId]: (template.data.object.defRights && template.data.object.defRights.length > 0 && template.data.object.defRights) || SystemRoles.defaults.appuser
          }}, processErrorLoc(599)
        );
      }
    }
  },
});

Template.rightsPanelUserRow.onCreated(function(){
  this.showDirectRights = new ReactiveVar(false);
});


Template.rightsPanelUserRow.helpers({
  userRightsGroup,
  isInviteEnabled,
  userStatusColor: function(user, object, objectType) {
    return (user && user.status && user.status.online)? "success":"";
    // return ""; //TODO, what are the rules for "success", "warning", "danger", "info"
  },
  hasAppAccess: function(user, object, objectType){
    // console.log("hasAppAccess", {user, object, objectType, has: SystemRoles.hasRight('view', 'app', object._id, user, 0)});
    switch(objectType){
      case "workspace":     return SystemRoles.hasRight('view', 'org', object._id, user, 383);      break;
      case "application":   return SystemRoles.hasRight('view', 'app', object._id, user, 384);      break;
      case "type":          return SystemRoles.hasRight('view', 'type', object._id, user, 385);     break;
      case "data":          return SystemRoles.hasRight('view', 'data', object, user, 386);         break;
      case "product":       return SystemRoles.hasRight('view', 'product', object._id, user, 387);  break;
    }
  },
});

Template.rightsPanelUserRow.events({
  'click .event_addDefaultRights': function (event, template) {
  	stopEvent(event, template, this);
  	Meteor.callWithLock((template.data.objectType == "workspace")? "validateJoinWorkspace": "validateJoinApplication", template.data.object._id, template.data.user._id, processErrorLoc(232)); // userId = this._id
  },
  'click .event_removeAllRights': async function (event, template) {
  	stopEvent(event, template, this);
  	var userId = template.data.user._id;
  	if(Meteor.userId() == userId){
      const {default: toastr} = await import('/imports/tools/client/toastr.js');
  		toastr.warning(Locale.translate('rights_admin_cannot_remove_itself'), Locale.translate('rights_admin_cannot_remove_itself_title'));
  	}else{
  		new Confirmation({
  			message: Locale.translate('rights_are_you_sure_remove'),
  			title: Locale.translate('rights_are_you_sure_remove_title'),
  			cancelText: Locale.translate('button_cancel'),
  			okText: Locale.translate('rights_are_you_sure_remove_button'),
  			success: false // whether the button should be green or red
  		}, (result) => {
  			if (result) {
  				Meteor.callWithLock((template.data.objectType == "workspace")? "removeFromWorkspace": "removeFromApplication", template.data.object._id, userId, processErrorLoc(233));
  			}
  		});
  	}
  },
  'click .event_cancelBillingUser': function (event, template) {
    stopEvent(event, template, this);
    if(template.data.objectType == "workspace"){
      new Confirmation({
        message: Locale.translate('invite_billing_user_cancel_confirm'),
        title: Locale.translate('invite_billing_user_cancel_confirm_title'),
        cancelText: Locale.translate('invite_button_keep_invite'),
        okText: Locale.translate('invite_button_cancel'),
        success: false // whether the button should be green or red
      }, (result) => {
        if (result) {
          Meteor.callWithLock("cancelBillingUser", template.data.object._id, processErrorLoc(433));
        }
      });
    }
  },
  'click .event_makeBillingUser': function (event, template) {
    stopEvent(event, template, this);
    if(template.data.objectType == "workspace"){
      new Confirmation({
        message: Locale.translate('invite_billing_user_confirm'),
        title: Locale.translate('invite_billing_user_confirm_title'),
        cancelText: Locale.translate('button_cancel'),
        okText: Locale.translate('invite_button_invite'),
        success: false // whether the button should be green or red
      }, (result) => {
        if (result) {
          Meteor.callWithLock("makeBillingUser", template.data.object._id, template.data.user._id, processErrorLoc(434));
        }
      });
    }
  },
  'click .event_toggleUserDirect': function(event, template){
    stopEvent(event, template, this);
    if(template.data.user.roles[template.data.object._id] && template.data.user.roles[template.data.object._id].length > 0){
      // remove the rights
      template.showDirectRights.set(false);
      Meteor.callWithLock("removeRight", template.data.user._id, template.data.user.roles[template.data.object._id], template.data.object._id, processErrorLoc(520));
    }else{
      // add the default object rights or SystemRoles.defaults.appuser
      Meteor.callWithLock("addRight", template.data.user._id, (template.data.object.defRights && template.data.object.defRights.length > 0 && template.data.object.defRights) || SystemRoles.defaults.appuser, template.data.object._id, processErrorLoc(521));
    }
  },
  'click .event_toggleUserRole': function(event, template){
    stopEvent(event, template, this);
    if(this.userRolesKeys && this.userRolesKeys.length > 0 && !!~this.userRolesKeys.indexOf(this.group.id)){ // if has the role, remove
      Meteor.callWithLock('removeRole', this.user._id, this.group.id, template.data.object._id);
    }else{ // else add
      Meteor.callWithLock('addRole', this.user._id, this.group.id, template.data.object._id);
    }
  },
  'click .event_showDirectRights': function(event, template){
    stopEvent(event, template, this);
    template.showDirectRights.toggle();
  },

  // 'click .event_acceptBillingUser': function (event, template) {
  //   stopEvent(event, template, this);
  //   if(template.data.objectType == "workspace"){
  //     new Confirmation({
  //       message: Locale.translate('invite_billing_user_accept_confirm'),
  //       title: Locale.translate('invite_billing_user_accept_confirm_title'),
  //       cancelText: Locale.translate('invite_button_reject'),
  //       okText: Locale.translate('invite_button_accept'),
  //       success: false // whether the button should be green or red
  //     }, (result) => {
  //       if (result) {
  //         Meteor.callWithLock("acceptBillingUser", template.data.object._id, processErrorLoc(435));
  //       }
  //     });
  //   }
  // },
});


Template.rightsUserProfile.events({
  'click .event_directAccess': function(event, template){
    stopEvent(event, template, this);
    template.data.currentRoleEdit.set(null);
    Meteor.setTimeout(()=>{
      template.$('.show').removeClass('show');
    }, 250);
  },
  'click .event_useRole': function(event, template){
    stopEvent(event, template, this);
    template.data.currentRoleEdit.set(this.group.id);
    Meteor.setTimeout(()=>{
      template.$('.show').removeClass('show');
    }, 250);
  },
  // 'click .event_editRoleName': function(event, template){
  //   stopEvent(event, template, this);
  //   template.currentRoleEdit.set(this.group.id);
  // },
  'click .event_toggleDefault': function(event, template){
    stopEvent(event, template, this);
    let defRoleGroup = template.data.object.defRoleGroup || [];
    if(!!~defRoleGroup.indexOf(this.group.id)){
      defRoleGroup = _.without(defRoleGroup, this.group.id);
    }else{
      defRoleGroup.push(this.group.id);
    }
    Meteor.callWithLock("updateSetting", template.data.objectType, template.data.object._id, "defRoleGroup", defRoleGroup, processErrorLoc(596));
  },
  'click .event_deleteRole': function(event, template){
    stopEvent(event, template, this);

    new Confirmation({
      message: 'Are you sure you want to delete this role? The users with this role will not have access to its rights anymore.',
      title: 'Delete the role',
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result) {
        const oldRoleGroup = template.data.object.roleGroups || [];
        const newRoleGroup = [];
        console.log("DELETE ROLE", {oldRoleGroup, newRoleGroup, context: this});
        for (var i = 0; i < oldRoleGroup.length; i++) {
          if(this.group.id != oldRoleGroup[i].id){
            newRoleGroup.push(oldRoleGroup[i]);
          }
        }

        const defRoleGroup = template.data.object.defRoleGroup || [];
        if(!!~template.data.object.defRoleGroup.indexOf(this.group.id)){
          // delete default if the role was default as well
          Meteor.callWithLock("updateSetting", template.data.objectType, template.data.object._id, ["roleGroups", "defRoleGroup"], [newRoleGroup, _.without(defRoleGroup, this.group.id)], processErrorLoc(597));
        }else{
          Meteor.callWithLock("updateSetting", template.data.objectType, template.data.object._id, "roleGroups", newRoleGroup, processErrorLoc(597));
        }
        template.data.currentRoleEdit.set(template.data.defRoleGroup && template.data.defRoleGroup[0] || null); // reset selector
      }
    });
  },
  'submit .event_createRoleGroup': async function (event, template) {
    stopEvent(event, template, this);
    const roleGroups = template.data.object.roleGroups || [];
    const newRoleName = event.target.roleName.value;
    roleGroups.push({
      id: Random.id(),
      name: newRoleName,
      rights: SystemRoles.defaults.appuser
    });
    try{
      await Meteor.callWithLockAsync("updateSetting", template.data.objectType, template.data.object._id, "roleGroups", roleGroups);
      event.target.roleName.value="";
    }catch(error){
      processError(error,598)
    }
  },
});
