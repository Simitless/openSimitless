import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { RolesFunctions } from '/imports/security/methodsRolesUsers.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD appFunctions.js");

function genUrlId(wsUrlId, appName, appId){
  const rootid = wsUrlId+"-"+s.slugify(appName);
  let idnumber = 0;
  let urlid = rootid.substring(0,40);
  const app = appId && Applications.findFromUrlId(urlid, {fields: {_id: 1}});

  if(!appId || appId && app && (app._id != appId)){ // if one of the pastid match the new appName requirements, no need to generate a new one.
    while(Applications.findFromUrlId(urlid, {fields: {_id: 1}})){
      urlid = rootid.substring(0,38)+"-"+(++idnumber);
    }
  }
  return urlid;
}

// export const
export const AppsFunctions = {
  createApplication: function(callerId, userId, appName, wsId){
    SimLog.path({callerId, userId, appName, wsId});
    check(appName, String);
    check(wsId, String);

    //TODO check if the user is logged and can create an app...

    //build variables to be used
    const ws = Workspaces.findOne({_id: wsId}, {fields: {urlid: 1, lang: 1, name: 1}});
    const urlid = genUrlId(ws.urlid, appName);
    const modDate = (new Date()).toISOString();

    const app = {
      urlid: urlid,
      // name: appName.substring(0,150),
      orgId: wsId,
      suggest: true,
      listed: true,
      // smtp: {}
      // nobread: false, nofoot :false, greyhead: false, wl: false, color: false, scss: false, css: false,
      // showSale: false,
      // showWf: false,
      // showViz: false,
      on: modDate,
      by: userId,
      mod: modDate,
      modby: userId,
      view: {code: "sun"},
      licence: "sdl",
      lang: ws.lang || Locale.defaultLanguage,
      i18n: {
        [ws.lang || Locale.defaultLanguage]: {
          name: appName.substring(0,150),
        }
      },
      // defRights: [],
      defRoleGroup: SystemRoles.defaultRoleGroup,
      roleGroups: SystemRoles.defaultsRoleGroups,
    };
    const appId = Applications.insert(app);

    //add the application to the workspace
    Workspaces.update({_id: wsId}, {$addToSet: {appIds: appId }});

    SimLog.dev("done creating app", appId, urlid, ws.name);

    return {urlid, _id: appId};
  },
  deleteApplication: async function(callerId, userId, appId){
    SimLog.path({callerId, userId, appId});

    const appdata = Applications.findOne({_id: appId});

    // on client, only delete the app itself. the actual content will be erased on the server
    if(appdata){
      //delete roles fully, erase every trace if it.
      Meteor.users.update({["roles."+appId]: {$exists: true}}, {$unset: {["roles."+appId]: null}},{multi: true});
      Workspaces.update({_id: appdata.orgId }, {$pull: {appIds: appId }} );
      Applications.remove({_id: appId});
    }

    return true;
  },
  requestJoinApplication: function(callerId, userId, appId){
    SimLog.path({callerId, userId, appId});

    const app = Applications.findOne({_id: appId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1, urlid: 1, lang: 1, i18n:1, orgId: 1, open: 1}});
    const ws = Workspaces.findOne({_id: app.orgId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1}})
    const user = Meteor.users.findOne({_id: userId}, {fields: {profile: 1}});

    if(app && ws && user){
     if(app.open){
       RolesFunctions.addRight(callerId, user._id, app.defRights, app._id);
       Meteor.users.update({_id: user._id}, {$set: {['roleGroup.'+app._id]: app.defRoleGroup}});
       if(ws && ws.defRights && ws.defRights.length > 0){
         RolesFunctions.addRight(callerId, user._id, ws.defRights, ws._id); // add the user to the workspace as well as app
         Meteor.users.update({_id: user._id}, {$set: {['roleGroup.'+ws._id]: ws.defRoleGroup}});
      }
     }else{
       Applications.update( {_id: appId}, {$addToSet : {reqUsr: userId }});
     }
    }
  },
  validateJoinApplication: function(callerId, userId, appId){
    SimLog.path({callerId, userId, appId, userId});

    const app = Applications.findOne({_id: appId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1, urlid: 1, lang: 1, i18n:1, orgId: 1, open: 1}});
    const ws = Workspaces.findOne({_id: app.orgId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1}})
    const user = Meteor.users.findOne({_id: userId}, {fields: {profile: 1}});

    if(app && ws && user){
      RolesFunctions.addRight(callerId, user._id, app.defRights, app._id);
      Meteor.users.update({_id: user._id}, {$set: {['roleGroup.'+app._id]: app.defRoleGroup}});
      if(ws && ws.defRights && ws.defRights.length > 0){
        RolesFunctions.addRight(callerId, user._id, ws.defRights, ws._id); // add the user to the workspace as well as app
        Meteor.users.update({_id: user._id}, {$set: {['roleGroup.'+ws._id]: ws.defRoleGroup}});
      }
      Applications.update({_id: appId}, {$pull : {reqUsr: userId }});
    }
  },
  rejectJoinApplication: function(callerId, userId, appId){ //TODO check has the rights
    SimLog.path({callerId, userId, appId, userId});

    const app = Applications.findOne({_id: appId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1, lang: 1, i18n: 1, orgId: 1}});
    const user = Meteor.users.findOne({_id: userId}, {fields: {profile: 1}});

    if(app && user){
      Applications.update( {_id: appId}, {$pull : {reqUsr: userId }});
    }
  },
  leaveApplication: function(callerId, userId, appId){ //TODO check if used, if should be used or if sholud be replaced by removeFromApplication as it supports self apparently
    SimLog.path({callerId, userId, appId});
    return AppsFunctions.removeFromApplication(callerId, userId, appId);
  },
  removeFromApplication: function(callerId, userId, appId){
    SimLog.path({callerId, userId, appId, userId});
    const app = Applications.findOne({_id: appId}, {fields: {i18n: 1, lang: 1, langs: 1}});
    const user = Meteor.users.findOne({_id: userId}, {fields: {profile: 1, roles: 1, roleGroup: 1}});

    if(app && user){
      //then remove from app and all sub-objects
      RolesFunctions.removeRight(callerId, user._id, _.union(
        SystemRoles.getRoleCodesOfType("type"),
        SystemRoles.getRoleCodesOfType("data"),
        SystemRoles.getRoleCodesOfType("self"),
        SystemRoles.getRoleCodesOfType("dash"),
        SystemRoles.getRoleCodesOfType("file"),
        SystemRoles.getRoleCodesOfType("workflow"),
        SystemRoles.getRoleCodesOfType("product"),
        SystemRoles.getRoleCodesOfType("landing"),
        SystemRoles.getRoleCodesOfType("app"),
      ), appId);

      console.log("removeFromApp", user, appId);
      if(user.roleGroup && user.roleGroup[appId] && user.roleGroup[appId].length > 0){
        RolesFunctions.removeRole(callerId, user._id, user.roleGroup[appId], appId);
      }
    }

    return true;
  },
  updateAppIcon: function(callerId, userId, appId, details){
    SimLog.path({callerId, userId, appId});
    check(appId, Match.DocumentId);
    check(details, Match.Maybe(Object));

    if(details){
      return Applications.update({ _id: appId}, {$set: { icon: details, mod: (new Date()).toISOString(), modby: Meteor.userId() }});
    }else{
      return Applications.update({ _id: appId}, {$unset: {icon: null}, $set: {mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }
  },
  updateAppName: function(callerId, userId, appId, name, lang){
    SimLog.path({callerId, userId, appId, userId, name, lang});
    check(appId, Match.DocumentId);
    check(name, String);
    check(lang, String);

    const app = Applications.findOne(appId, {fields: {_id: 1, urlid: 1, orgId: 1, lang: 1, langs: 1}});
    let urlid = app.urlid;
    if(lang == app.lang){
      const ws = Workspaces.findOne(app.orgId, {fields: {urlid: 1}});
      urlid = genUrlId(ws.urlid, name || app._id, app._id);
      Applications.update({_id: appId}, {$set: {urlid}, $addToSet: {pastid: app.urlid}});
    }

    Meteor.call("updateSetting", "application", appId, "i18n."+lang+".name", name);
    return urlid;
  },
  migrateLanguage: async function(callerId, userId, appId, oldLang, newLang){
    SimLog.path({callerId, userId, appId, oldLang, newLang});
    check(appId, Match.DocumentId);
    check(oldLang, String);
    check(newLang, String);

    const { Types } = await import('/imports/database/collections/types.js');
    Types.find({appId: appId}, {fields: {i18n: 1}}).forEach((o)=>{
      Types.update({_id: o._id}, {$set: {["i18n."+newLang]: o.i18n[oldLang]}, $unset: {["i18n."+oldLang]: null}});
    });

    Applications.find({_id: appId}, {fields: {i18n: 1}}).forEach((o)=>{
      Applications.update({_id: o._id}, {$set: {["i18n."+newLang]: o.i18n[oldLang]}, $unset: {["i18n."+oldLang]: null}});
    });
  },
}
