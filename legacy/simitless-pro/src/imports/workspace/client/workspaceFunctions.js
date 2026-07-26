import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD workspaceFunctions.js");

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
  createWorkspace: async function(callerId, userId, wsName, wsLang){
    SimLog.path({callerId, userId, wsName, wsLang});
    check(wsName, Match.Maybe(String));
    check(wsLang, String);

    //build variables to be used
    const urlid = wsName && genUrlId(wsName) || null;
    const user = Meteor.users.findOne({_id: userId});
    const modDate = (new Date()).toISOString();

    const { Quotas } = await import('/imports/tools/quotas/');

    const newWorkspace = {
      billUsr: user._id,
      profile: {
        address:"", //TODO don't record empty text
        website:"", //TODO suggest that based on registration email domain unless it is part of the known free email providers
      },
      billing: Quotas.generateBaseValues({lang: wsLang, options: {
        by: userId,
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

    return false; // if this is the server returning true, the client will then redirect using a callback. for the client replying, it should say "loading"
  },
  deleteWorkspace: async function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId});

    //TODO notify everybody that workspace is deleted, notify other admins.
    //TODO, check that all bills have been settled

    //build variables to be used
    var ws = Workspaces.findOne({_id: wsId}, {fields: {appIds: 1}});

    if(ws.appIds){
      const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

      for(let i=0; i < ws.appIds.length;i++){
        await AppsFunctions.deleteApplication(callerId, userId, ws.appIds[i])
      }
    }

    //Meteor.users.update( { "profile.orgIds": wsId }, { $pull: { "profile.orgIds": wsId }} );
    Meteor.users.update({["roles."+wsId]: {$exists: true}}, {$unset: {["roles."+wsId]: null}},{multi: true});
    Workspaces.remove({_id: wsId});
  },
  requestJoinWorkspace: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId});
    const ws = Workspaces.findOne({_id: wsId});
    const user = Meteor.users.findOne({_id: userId});
    if(ws && user){
      Workspaces.update( {_id: wsId}, {$addToSet : {reqUsr: user._id }});
    }
  },
  validateJoinWorkspace: async function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId, userId});
    const ws = Workspaces.findOne({_id: wsId}, {fields: {name: 1, urlid: 1, defRights: 1, defRoleGroup: 1, lang: 1}});
    if(ws && userId){
      const { RolesFunctions } = await import('/imports/security/methodsRolesUsers.js');
      RolesFunctions.addRight(callerId, userId, ws.defRights, ws._id)
      Workspaces.update( {_id: wsId}, {$pull : {reqUsr: userId }});
    }
  },
  rejectJoinWorkspace: function(callerId, userId, wsId){ //TODO check has the rights
    SimLog.path({callerId, userId, wsId, userId});
    const ws = Workspaces.findOne({_id: wsId}, {fields: {name: 1}});
    if(ws && userId){
      Workspaces.update( {_id: wsId}, {$pull : {reqUsr: userId }});
    }
  },
  leaveWorkspace: function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId});
    const ws = Workspaces.findOne({_id: wsId});
    const user = Meteor.users.findOne({_id: userId});
    return WorkspaceFunctions.removeFromWorkspace(callerId, userId, wsId, user._id);
  },
  removeFromWorkspace: async function(callerId, userId, wsId){
    SimLog.path({callerId, userId, wsId, userId});
    const ws = Workspaces.findOne({_id: wsId});
    if(ws && !(ws.billUsr == userId || ws.newbillUsr == userId) ){
      // first remove from applications (this will also remove from products and sub-accesses)
      const apps = Applications.find({orgId: wsId}, {fields: {_id: 1}}).fetch();
      if(apps.length > 0){
        const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');
        _.each(apps, (app) =>{
          if(SystemRoles.hasRight("view", "app", app._id, userId)){
            AppsFunctions.removeFromApplication(callerId, userId, app._id);
          }
        });
      }
      //then remove from org
      const { RolesFunctions } = await import('/imports/security/methodsRolesUsers.js');
      RolesFunctions.removeRight(callerId, userId, SystemRoles.getRoleCodesOfType("org"), wsId);

      const user = Meteor.users.findOne({_id: userId}, {fields: {profile: 1, roles: 1, roleGroup: 1}});
      if(user.roleGroup && user.roleGroup[wsId] && user.roleGroup[wsId].length > 0){
        RolesFunctions.removeRole(callerId, user._id, user.roleGroup[wsId], wsId);
      }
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

    // console.log("CHANGE NAME", wsId, name);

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

    if(details){
      return Workspaces.update(wsId, {$set: { icon: details, mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }else{
      return Workspaces.update(wsId, {$unset: {icon: null}, $set:{ mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }
  },
}
