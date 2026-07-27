import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsWorkspaces.js");

Meteor.methods({
  createWorkspace: async function(wsName, wsLang){
    SimLog.path({wsName, wsLang});
    check(wsName, Match.Maybe(String));
    check(wsLang, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkLogged();
    if(SystemRoles.isBanned(Meteor.user())){ throwError(5106); }

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return await WorkspaceFunctions.createWorkspace(Meteor.userId(), Meteor.userId(), wsName, wsLang);
  },
  deleteWorkspace: async function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('delete', 'org', wsId, Meteor.user(), 307);

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return await WorkspaceFunctions.deleteWorkspace(Meteor.userId(), Meteor.userId(), wsId);
  },
  requestJoinWorkspace: async function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkLogged();

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return WorkspaceFunctions.requestJoinWorkspace(Meteor.userId(), Meteor.userId(), wsId);
  },
  validateJoinWorkspace: async function(wsId, userId){
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('rights', 'org', wsId, Meteor.user(), 308);

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return WorkspaceFunctions.validateJoinWorkspace(Meteor.userId(), userId, wsId);
  },
  rejectJoinWorkspace: async function(wsId, userId){ //TODO check has the rights
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('rights', 'org', wsId, Meteor.user(), 309);

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return WorkspaceFunctions.rejectJoinWorkspace(Meteor.userId(), userId, wsId);
  },
  leaveWorkspace: async function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('view', 'org', wsId, Meteor.user(), 310);

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return WorkspaceFunctions.leaveWorkspace(Meteor.userId(), Meteor.userId(), wsId);
  },
  removeFromWorkspace: async function(wsId, userId){
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    if(userId == Meteor.userId())
      SystemRoles.checkHasRight('view', 'org', wsId, Meteor.user(), 311);
    else
      SystemRoles.checkHasRight('rights', 'org', wsId, Meteor.user(), 312);

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return WorkspaceFunctions.removeFromWorkspace(Meteor.userId(), userId, wsId);
  },
  requestChangeBillingResponsibility: async function(wsId, userId){
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);
    const ws = Workspaces.findOne({_id: wsId}, {_id: 1, billUsr: 1});
    if(ws){
      if(Meteor.userId() && Meteor.userId() != ws.billUsr){ // unless user is billing user
        const { SystemRoles } = await import('/imports/security/systemRoles.js');
        SystemRoles.checkHasRight('billing', 'org', wsId, Meteor.user(), 306);
      }

      const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
      return WorkspaceFunctions.requestChangeBillingResponsibility(Meteor.userId(), userId, wsId);
    }
  },
  acceptChangeBillingResponsibility: async function(wsId, userId){
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);
    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkLogged();
    if(Meteor.userId() == userId){
      const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
      return WorkspaceFunctions.acceptChangeBillingResponsibility(Meteor.userId(), userId, wsId);
    }
  },
  saveBillingSuggestion: async function(wsId, billing){
    SimLog.path({wsId, billing});
    check(wsId, Match.DocumentId);
    check(billing, Object); //TODO check billing structure

    const ws = Workspaces.findOne({_id: wsId}, {fields: {_id: 1, billUsr: 1}});

    if(ws){
      if(Meteor.userId() && Meteor.userId() != ws.billUsr){ // unless user is billing user
        const { SystemRoles } = await import('/imports/security/systemRoles.js');
        SystemRoles.checkHasRight('billing', 'org', wsId, Meteor.user(), 304);
      }
      const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
      return WorkspaceFunctions.saveBillingSuggestion(Meteor.userId(), Meteor.userId(), wsId, billing);
    }
  },
  eraseNewBilling: async function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    const ws = Workspaces.findOne({_id: wsId}, {_id: 1, billUsr: 1});
    if(Meteor.userId() && Meteor.userId() == ws.billUsr){
      const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
      return WorkspaceFunctions.eraseNewBilling(Meteor.userId(), Meteor.userId(), wsId);
    }else{
      throwError(5107);
    }
  },
  updateWorkspaceName: async function(wsId, name){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    check(name, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('edit', 'org', wsId, Meteor.user(), 305);

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return WorkspaceFunctions.updateWorkspaceName(Meteor.userId(), Meteor.userId(), wsId, name);
  },
  updateWorkspaceIcon: async function(wsId, details){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    check(details, Match.Maybe(Object));

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('edit', 'org', wsId, Meteor.user(), 313);

    const { WorkspaceFunctions } = await import('/imports/workspace/client/workspaceFunctions.js');
    return WorkspaceFunctions.updateWorkspaceIcon(Meteor.userId(), Meteor.userId(), wsId, details);
  },
});
