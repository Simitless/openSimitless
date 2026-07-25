import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { Template } from 'meteor/templating';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Invitations } from '/imports/database/collections/invitations.js';
import { RolesFunctions } from '/imports/security/methodsRolesUsers.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import rwindow from '/imports/tools/client/rwindow.js';
import './checklogged.js';
import './userRights.html';

//console.log("LOAD userRights.js");

Template.userRightsToggle.helpers({
  hasRights: function(mode, code, groupId, object, user, product, currentRoleEdit){
    if(mode == "default"){
      if(currentRoleEdit){
        const group = _.findWhere(object.roleGroups, {id: currentRoleEdit});
        return group && group.rights && !!~group.rights.indexOf(code);
      }else{
        return object.defRights && !!~object.defRights.indexOf(code);
      }
    }else if(mode == "invite"){
      const invite = Invitations.findOne({ email: user, $or: [{appId: object._id},{orgId: object._id}, {appId: object.appId}, {orgId: object.orgId}] });
      if(invite){
        return invite.rights && invite.rights[object._id] && !!~invite.rights[object._id].indexOf(code);
      }else return false;
    }else if(mode == "user"){
      if(groupId == "simitless"){
        return SystemRoles.isInSystemRole(user, code);
      }else{
        return SystemRoles.hasDirectRight(user, code, (object && object._id)); // here we need the real record so we don't use SystemRoles.hasRight (now direct access is wrapped in hasDirectRight)
      }
    }else if(mode == "product"){
      return product && product.roles && product.roles[object._id] && !!~product.roles[object._id].indexOf(code);
    }
    return false;
  },
  lockedRights: function(code, user){
    const thisUserId = Meteor.userId();
    return (user && (user == thisUserId || user._id == thisUserId))
      && !!~SystemRoles.lockedAdmin.indexOf(code);
  }
});


Template.userRightsToggle.events({
  'click .event_toggleDefaultRight': function(event, template) {
		stopEvent(event, template, this);
    if(template.data.currentRoleEdit){
      let roleGroups = template.data.object.roleGroups || [];
      const currentRoleEdit = template.data.currentRoleEdit;
      const code = template.data.right.code;
      //TODO not compatible with objectType "data"
      const group = _.findWhere(roleGroups, {id: currentRoleEdit});
      if (group && group.rights && !!~group.rights.indexOf(code)) {
        for (let i = 0; i < roleGroups.length; i++) {
          roleGroups[i]
          if(roleGroups[i].id == currentRoleEdit){
            roleGroups[i].rights = _.without(roleGroups[i].rights, code); //remove
          }
        }
      } else {
        if(group){
          for (let i = 0; i < roleGroups.length; i++) {
            roleGroups[i]
            if(roleGroups[i].id == currentRoleEdit){
              roleGroups[i].rights.push(code); //add
            }
          }

        }else{
          roleGroups.push({
            id: currentRoleEdit,
            rights: [code],
          });
        }
      }
      console.log("UPDATE roleGroups", roleGroups);
      Meteor.callWithLock("updateSetting", template.data.objectType, template.data.object._id, "roleGroups", roleGroups, true, processErrorLoc(519))
    }else{
      if (template.data.object && template.data.object.defRights && !!~template.data.object.defRights.indexOf(template.data.right.code)) {
        //TODO not compatible with objectType "data"
        Meteor.callWithLock("removeSetting", template.data.objectType, template.data.object._id, "defRights", template.data.right.code, processErrorLoc(234))
      } else {
        Meteor.callWithLock("addSetting", template.data.objectType, template.data.object._id, "defRights", template.data.right.code, true, processErrorLoc(235))
      }
    }
	},
  'click .event_toggleInviteRight': function(event, template) {
    stopEvent(event, template, this);

    let invite = Invitations.findOne({ email: template.data.user, $or: [{appId: template.data.object._id},{orgId: template.data.object._id}, {appId: template.data.object.appId}, {orgId: template.data.object.orgId}] });
    if(invite){
      if(invite.rights && invite.rights[template.data.object._id] && !!~invite.rights[template.data.object._id].indexOf(template.data.right.code)){
        console.log("toggle, invite exists with right -> remove", template.data.object._id, template.data.user, {[template.data.object._id]: [template.data.right.code]});
        if(template.data.objectType == "workspace" && !template.data.appLevel){
          Meteor.callWithLock("removeWorkspaceInvite", template.data.object._id, template.data.user, {rights: {[template.data.object._id]: [template.data.right.code]}}, processErrorLoc(236));
        }else{
          Meteor.callWithLock("removeApplicationInvite", (template.data.objectType == "application")? template.data.object._id : ((template.data.appLevel)? template.data.appLevel._id: template.data.object.appId), template.data.user, {rights: {[template.data.object._id]: [template.data.right.code]}}, processErrorLoc(237));
        }
      }else{
        console.log("toggle, invite exists but no right -> add", template.data.object._id, template.data.user, {[template.data.object._id]: [template.data.right.code]});
        if(template.data.objectType == "workspace" && !template.data.appLevel){
          Meteor.callWithLock("inviteToWorkspace", template.data.object._id, template.data.user, {rights: {[template.data.object._id]: [template.data.right.code]}}, processErrorLoc(238));
        }else{
          Meteor.callWithLock("inviteToApplication", (template.data.objectType == "application")? template.data.object._id : ((template.data.appLevel)? template.data.appLevel._id: template.data.object.appId), template.data.user, {rights: {[template.data.object._id]: [template.data.right.code]}}, processErrorLoc(239));
        }
      }
    }else{
      console.log("toggle, invite does not exists -> create invite", template.data.object._id, template.data.user, {[template.data.object._id]: [template.data.right.code]});
      if(template.data.objectType == "workspace" && !template.data.appLevel){
        Meteor.callWithLock("inviteToWorkspace", template.data.object._id, template.data.user, {rights: {[template.data.object._id]: [template.data.right.code]}}, async function(error){
          if(!processError(error,240)){
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('rights_invite_sent', {
              address: template.data.user,
              object: template.data.object.name
            }),Locale.translate('rights_invite_sent_title'));
          }
        });
      }else{
        Meteor.callWithLock("inviteToApplication", (template.data.objectType == "application")? template.data.object._id : ((template.data.appLevel)? template.data.appLevel._id: template.data.object.appId), template.data.user, {rights: {[template.data.object._id]: [template.data.right.code]}}, async function(error){
          if(!processError(error,250)){
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('rights_invite_sent', {
              address: template.data.user,
              object: Locale.field(template.data.object, 'name', template.data.object)
            }),Locale.translate('rights_invite_sent_title'));
          }
        });
      }
    }
  },
	'click .event_toggleUserRight': async function(event, template) {
		stopEvent(event, template, this);
    const userId = template.data.user && template.data.user._id || template.data.user;
    const hasRight = (template.data.group.group != "simitless" && template.data.object && template.data.object._id && SystemRoles.hasDirectRight( // here we need to get the real record so we don't use the SystemRoles.hasRight // now the direct call is wrapped in hasDirectRight
      template.data.user, template.data.right.code, (template.data.object && template.data.object._id)
    )) || SystemRoles.isInSystemRole(userId, template.data.right.code);

		if(hasRight){
			if (!SystemRoles.isInSystemRole(userId, ['simitless-impersonate']) && Meteor.userId() == userId && !!~SystemRoles.lockedAdmin.indexOf(template.data.right.code)) {
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
				toastr.warning(Locale.translate('rights_admin_cannot_remove_itself'), Locale.translate('rights_admin_cannot_remove_itself_title'));
			}else{
				Meteor.callWithLock("removeRight", userId, template.data.right.code, (template.data.object && template.data.object._id) || (template.data.group.group =="simitless" && "simitless"), processErrorLoc(251));
			}
		}else{
			Meteor.callWithLock("addRight", userId, template.data.right.code, (template.data.object && template.data.object._id) || (template.data.group.group =="simitless" && "simitless"), processErrorLoc(252));
		}
  },
  'click .event_toggleProductRight': function(event,template){
    stopEvent(event, template, this);
    const code = template.data.right.code;
    const object = template.data.object;
    const product = template.data.product;

    if(product && product.roles && product.roles[object._id] && !!~product.roles[object._id].indexOf(code))
      Meteor.callWithLock("removeProductRole", product._id, code,  object._id, processErrorLoc(276));
    else
      Meteor.callWithLock("addProductRole", product._id, code, object._id, processErrorLoc(277));
  }
});
