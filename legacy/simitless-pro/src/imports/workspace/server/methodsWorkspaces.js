import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Quotas } from '/imports/tools/quotas/';
import { AppsFunctions } from '/imports/app/server/methodsApplications.js';
import { RolesFunctions } from '/imports/security/methodsRolesUsers.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { InternalNotifications } from '/imports/notifications/server/internalNotify.js';
import { FileToolsServer } from '/imports/tools/uploadZone/server/fileTools.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

function genUrlId(wsName, wsId){
  const rootid = s.slugify(wsName);
  let idnumber = 0;
  let urlid = rootid.substring(0,20);
  const ws = wsId && Workspaces.findFromUrlId(urlid, {fields: {_id: 1}});

  if(!wsId || wsId && ws && (ws._id != wsId)){ // if one of the pastid match the new appName requirements, no need to generate a new one.
    while(Workspaces.findFromUrlId(urlid, {fields: {_id: 1}})){
      urlid = rootid.substring(0,18)+"-"+(++idnumber);
    }
  }
  return urlid;
}

// export const
export const WorkspaceFunctions = {
  createWorkspace: function(callerId, userId, wsName, wsLang){
    SimLog.path({callerId, userId, wsName, wsLang});
    check(wsName, Match.Maybe(String));
    check(wsLang, String);

    //build variables to be used
    const urlid = wsName && genUrlId(wsName) || null;
    const user = Meteor.users.findOne({_id: userId});
    const modDate = (new Date()).toISOString();

    const newWorkspace = {
      referrer: user.lastReferrer,
      billUsr: user._id,
      profile: {
        address:"", //TODO don't record empty text
        website:"", //TODO suggest that based on registration email domain unless it is part of the known free email providers
      },
      billing: Quotas.generateBaseValues({lang: wsLang, options: {
        objUsage: 0,
        fileUsage: 0,
        peakUsrs: 0,
        // avgUsrs: 1
      }}),
      lang: wsLang,
      on: modDate,
      by: user._id,
      mod: modDate,
      modby: user._id,
      defRights: SystemRoles.defaults.orguser,
    };

    if(wsName && urlid) newWorkspace.urlid = urlid;
    if(wsName && wsName.length > 0) newWorkspace.name = wsName.substring(0,150);

    const wsId = Workspaces.insert(newWorkspace);
    if(!wsName) Workspaces.update(wsId, {$set: {urlid: wsId}});

    //add the workspace to the user profile
    SystemRoles.addRights(user._id, SystemRoles.defaults.orgcreator, wsId); // need to do it directly as there's no rights on the user yet to validate more right to give rights

    return urlid || wsId; // if this is the server returning true, the client will then redirect using a callback. for the client replying, it should say "loading"
  },
  deleteWorkspace: async function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId});

    //TODO notify everybody that workspace is deleted, notify other admins.
    //TODO, check that all bills have been settled

    //build variables to be used
    const ws = Workspaces.findOne({_id: wsId}, {fields: {appIds: 1}});

    if(ws){
      if(ws.appIds){
        for(let i=0; i < ws.appIds.length;i++){
          await AppsFunctions.deleteApplication(callerId, userId, ws.appIds[i])
        }
      }

      //Meteor.users.update( { "profile.orgIds": wsId }, { $pull: { "profile.orgIds": wsId }} );
      Meteor.users.update({["roles."+wsId]: {$exists: true}}, {$unset: {["roles."+wsId]: null}},{multi: true});
      try{
        Meteor.call("deleteStripeCustomer", wsId);
      }catch(error){
        if(error.error == 5082){
          console.warn("Error deleting stripe customer [5082] -> ignoring and continuing with workspace deleting.", wsId);
        }else throw error;
      }
      return Workspaces.remove({_id: wsId});
    }
  },
  requestJoinWorkspace: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId});
    const ws = Workspaces.findOne({_id: wsId});
    const user = Meteor.users.findOne({_id: userId});
    if(ws && user){
      Workspaces.update( {_id: wsId}, {$addToSet : {reqUsr: user._id }});
      InternalNotifications.notifyRole("org-rights", ws._id, 'notify_send_user_request_join_workspace', {user_name: user.profile.name, user_username: user.profile.username, app_name: ws.name, app_urlid: ws.urlid}, "success");
    }
  },
  validateJoinWorkspace: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId, userId});
    const ws = Workspaces.findOne({_id: wsId}, {fields: {name: 1, urlid: 1, defRights: 1, defRoleGroup: 1, lang: 1}});
    if(ws && userId){
      RolesFunctions.addRight(callerId, userId, ws.defRights, ws._id)
      Workspaces.update( {_id: wsId}, {$pull : {reqUsr: userId }});
      Meteor.call("addNotification", {
        from: 'admin',
        to: userId,
        status: "success",
        message: Locale.translate('notify_send_request_join_ws_accepted', {"ws_name": ws.name, "ws_url": '/'+(user.profile.lang || ws.lang || Locale.defaultLanguage)+'/w/'+ws.urlid}, (user.profile.lang || ws.lang ||Locale.defaultLanguage))
      });
    }
  },
  rejectJoinWorkspace: function(callerId, userId, wsId){ //TODO check has the rights
    SimLog.path({callerId, userId, wsId, userId});
    const ws = Workspaces.findOne({_id: wsId}, {fields: {name: 1, lang: 1}});
    if(ws && userId){
      Workspaces.update( {_id: wsId}, {$pull : {reqUsr: userId }});

      Meteor.call("addNotification", {
        from: 'admin',
        to: userId,
        status: "warning",
        message: Locale.translate('notify_send_request_join_ws_rejected', {"ws_name": ws.name, "lang": (user.profile.lang || ws.lang || Locale.defaultLanguage)}, (user.profile.lang || ws.lang || Locale.defaultLanguage))
      });
    }
  },
  leaveWorkspace: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId});
    const ws = Workspaces.findOne({_id: wsId});
    const user = Meteor.users.findOne({_id: userId});
    const ret = WorkspaceFunctions.removeFromWorkspace(callerId, userId, wsId, user._id);
    if(ret){
      InternalNotifications.notifyRole("org-rights", ws._id, 'notify_send_user_left_workspace', {user_name: user.profile.name, user_username: user.profile.username, ws_name: ws.name}, "info");
    }
    return ret;
  },
  removeFromWorkspace: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId, userId});
    const ws = Workspaces.findOne({_id: wsId});
    if(ws && !(ws.billUsr == userId || ws.newbillUsr == userId) ){
      // first remove from applications (this will also remove from products and sub-accesses)
      const apps = Applications.find({orgId: wsId}, {fields: {_id: 1}}).fetch();
      _.each(apps, (app) =>{
        if(SystemRoles.hasRight("view", "app", app._id, userId)){
          AppsFunctions.removeFromApplication(callerId, userId, app._id);
        }
      });
      //then remove from org
      RolesFunctions.removeRight(callerId, userId, SystemRoles.getRoleCodesOfType("org"), wsId);

      const user = Meteor.users.findOne({_id: userId}, {fields: {profile: 1, roles: 1, roleGroup: 1}});
      if(user.roleGroup && user.roleGroup[wsId] && user.roleGroup[wsId].length > 0){
        RolesFunctions.removeRole(callerId, user._id, user.roleGroup[wsId], wsId);
      }

      Meteor.call("addNotification", {
        from: 'admin',
        to: userId,
        status: "info",
        message: Locale.translateForUser(Meteor.users.findOne(userId, {fields: {profile: 1}}), 'notify_send_no_longer_member_workspace', {"ws_name": ws.name})
      });
    }else throwError(5109);
  },
  requestChangeBillingResponsibility: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId, userId});
    if(Meteor.users.findOne({_id: userId}))
      Workspaces.update( {_id: wsId}, {$set : {newbillUsr: userId}});
    //TODO, send notifications
  },
  acceptChangeBillingResponsibility: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId, userId});
    Workspaces.update( {_id: wsId}, {$set : {billUsr: userId}}, {$unset: { newbillUsr : null } });
    //TODO send notifications to everybody involved
  },
  saveBillingSuggestion: function(callerId, userId, wsId, billing){
    SimLog.path({callerId, userId, wsId, billing});
    billing.by = userId;
    Workspaces.update({_id: wsId}, {$set: {newBilling: billing}});
  },
  eraseNewBilling: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId});
    Workspaces.update({_id: wsId},{$unset: {newBilling: null}});
  },
  updateWorkspaceName: function(callerId, userId, wsId, name){
    SimLog.path({callerId, userId, wsId, userId, name});
    check(wsId, Match.DocumentId);
    check(name, String);

    const ws = Workspaces.findOne(wsId, {fields: {_id: 1, urlid: 1, orgId: 1}});
    const oldUrlid = ws.urlid;
    const newUrlid = genUrlId(name || ws._id, wsId);
    Workspaces.update({_id: wsId}, {$set: {urlid: newUrlid}, $addToSet: {pastid: oldUrlid}});

    Applications.find({orgId: wsId}, {fields: {_id: 1, urlid: 1, orgId: 1}}).forEach((app)=>{
      Applications.update({_id: app._id}, {$set: {urlid: newUrlid+app.urlid.slice(oldUrlid.length)}, $addToSet: {pastid: app.urlid}});
    });

    Meteor.call("updateSetting", "workspace", wsId, 'name', name);
    return newUrlid;
  },
  updateWorkspaceIcon(callerId, userId, wsId, details){
    SimLog.path({callerId, userId, wsId});
    check(wsId, Match.DocumentId);
    check(details, Match.Maybe(Object));

    const ws = Workspaces.findOne({ _id: wsId}, {fields: {icon: 1}});
    if(ws && ws.icon){
      FileToolsServer.removeS3Document(ws._id, ws.icon);
    }

    if(details){
      return Workspaces.update(wsId, {$set: { icon: details, mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }else{
      return Workspaces.update(wsId, {$unset: {icon: null}, $set:{ mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }
  },
  resetMarkDel(callerId, userId){
    SimLog.path({callerId, userId});

    const user = Meteor.users.findOne({_id: userId},{fields: {_id: 1, markDel: 1}});
    if(user.markDel){
      Meteor.users.update({_id: user._id}, {$unset: {markDel: null}});
      console.log("RESET DELETION MARK USER", user._id);
      console.log("RESET DELETION MARK WORKSPACE", Workspaces.update({billUsr: user._id}, {$unset: {markDel: null}}, {multi: true}));
    }
  },
  updateWorkspaceReferrer: function(callerId, userId, wsId, refcode){
    SimLog.path({callerId, userId, wsId, userId, refcode});
    check(wsId, Match.DocumentId);
    check(refcode, String);

    if(refcode.startsWith('R-')){
      const ws = Workspaces.findOne(wsId, {fields: {_id: 1, urlid: 1, orgId: 1, commissions: 1, referrer: 1}});
      const referrer = Meteor.users.findOne({refcode}, {fields: {_id: 1}});
      if(referrer){
        if(!ws.commissions || ws.commissions.length <= 0){
          Workspaces.update({_id: wsId}, {$set: {referrer: refcode}});
        }else{
          throwError(5112);
        }
      }else{
        throwError(5113);
      }
    }else{
      throwError(5113);
    }
  },
}

Meteor.methods({
  createWorkspace: function(wsName, wsLang){
    SimLog.path({wsName, wsLang});
    check(wsName, Match.Maybe(String));
    check(wsLang, String);
    SystemRoles.checkLogged();
    if(SystemRoles.isBanned(Meteor.user())){ throwError(5106); }

    return WorkspaceFunctions.createWorkspace(Meteor.userId(), Meteor.userId(), wsName, wsLang);
  },
  deleteWorkspace: async function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    SystemRoles.checkHasRight('delete', 'org', wsId, Meteor.user(), 302);

    return await WorkspaceFunctions.deleteWorkspace(Meteor.userId(), Meteor.userId(), wsId);
  },
  requestJoinWorkspace: function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    SystemRoles.checkLogged();

    return WorkspaceFunctions.requestJoinWorkspace(Meteor.userId(), Meteor.userId(), wsId);
  },
  validateJoinWorkspace: function(wsId, userId){
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);
    SystemRoles.checkHasRight('rights', 'org', wsId, Meteor.user(), 297);

    return WorkspaceFunctions.validateJoinWorkspace(Meteor.userId(), userId, wsId);
  },
  rejectJoinWorkspace: function(wsId, userId){ //TODO check has the rights
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);
    SystemRoles.checkHasRight('rights', 'org', wsId, Meteor.user(), 297);

    return WorkspaceFunctions.rejectJoinWorkspace(Meteor.userId(), userId, wsId);
  },
  leaveWorkspace: function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    SystemRoles.checkHasRight('view', 'org', wsId, Meteor.user(), 298);

    return WorkspaceFunctions.leaveWorkspace(Meteor.userId(), Meteor.userId(), wsId);
  },
  removeFromWorkspace: function(wsId, userId){
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);
    if(userId == Meteor.userId())
      SystemRoles.checkHasRight('view', 'org', wsId, Meteor.user(), 299);
    else
      SystemRoles.checkHasRight('rights', 'org', wsId, Meteor.user(), 300);

    return WorkspaceFunctions.removeFromWorkspace(Meteor.userId(), userId, wsId);
  },
  requestChangeBillingResponsibility: function(wsId, userId){
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);
    const ws = Workspaces.findOne({_id: wsId}, {_id: 1, billUsr: 1});
    if(ws){
      if(Meteor.userId() && Meteor.userId() != ws.billUsr)
        SystemRoles.checkHasRight('billing', 'org', wsId, Meteor.user(), 301);
      return WorkspaceFunctions.requestChangeBillingResponsibility(Meteor.userId(), userId, wsId);
    }
  },
  acceptChangeBillingResponsibility: function(wsId, userId){
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);
    SystemRoles.checkLogged();
    if(Meteor.userId() == userId){
      return WorkspaceFunctions.acceptChangeBillingResponsibility(Meteor.userId(), userId, wsId);
    }
  },
  saveBillingSuggestion: function(wsId, billing){
    SimLog.path({wsId, billing});
    check(wsId, Match.DocumentId);
    check(billing, Object); //TODO check billing structure

    var ws = Workspaces.findOne({_id: wsId}, {fields: {_id: 1, billUsr: 1}});

    if(ws){
      if(Meteor.userId() && Meteor.userId() != ws.billUsr) SystemRoles.checkHasRight('billing', 'org', wsId, Meteor.user(), 294);
      return WorkspaceFunctions.saveBillingSuggestion(Meteor.userId(), Meteor.userId(), wsId, billing);
    }
  },
  eraseNewBilling: function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    var ws = Workspaces.findOne({_id: wsId}, {_id: 1, billUsr: 1});
    if(Meteor.userId() && Meteor.userId() == ws.billUsr){
      return WorkspaceFunctions.eraseNewBilling(Meteor.userId(), Meteor.userId(), wsId);
    }else{
      throwError(5107);
    }
  },
  updateWorkspaceName: function(wsId, name){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    check(name, String);
    SystemRoles.checkHasRight('edit', 'org', wsId, Meteor.user(), 295);

    return WorkspaceFunctions.updateWorkspaceName(Meteor.userId(), Meteor.userId(), wsId, name);
  },
  updateWorkspaceIcon: function(wsId, details){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    check(details, Match.Maybe(Object));
    SystemRoles.checkHasRight('edit', 'org', wsId, Meteor.user(), 296);

    return WorkspaceFunctions.updateWorkspaceIcon(Meteor.userId(), Meteor.userId(), wsId, details);
  },
  resetMarkDel: function(){
    SimLog.path({});
    return WorkspaceFunctions.resetMarkDel(Meteor.userId(), Meteor.userId());
  },
  updateWorkspaceReferrer: function(wsId, refcode){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    check(refcode, String);
    SystemRoles.checkHasRight('billing', 'org', wsId, Meteor.user(), 466);

    return WorkspaceFunctions.updateWorkspaceReferrer(Meteor.userId(), Meteor.userId(), wsId, refcode);
  },
});
