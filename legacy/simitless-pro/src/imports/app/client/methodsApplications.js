import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.methods({
  createApplication: async function(appName, wsId){
    SimLog.path({appName, wsId});
    check(appName, String);
    check(wsId, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('create', 'app', wsId, Meteor.user(), 395);
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return AppsFunctions.createApplication(Meteor.userId(), Meteor.userId(), appName, wsId);
  },
  deleteApplication: async function(appId){
    SimLog.path({appId});
    check(appId, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('delete', 'app', appId, Meteor.user(), 396);
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return await AppsFunctions.deleteApplication(Meteor.userId(), Meteor.userId(), appId);
  },
  requestJoinApplication: async function(appId){
    SimLog.path({appId});
  	check(appId, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkLogged();
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return AppsFunctions.requestJoinApplication(Meteor.userId(), Meteor.userId(), appId);
  },
  validateJoinApplication: async function(appId, userId){
    SimLog.path({appId, userId});
    check(appId, String);
    check(userId, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 397);
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return AppsFunctions.validateJoinApplication(Meteor.userId(), userId, appId);
  },
  rejectJoinApplication: async function(appId, userId){ //TODO check has the rights
    SimLog.path({appId, userId});
    check(appId, String);
    check(userId, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 398);
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return AppsFunctions.rejectJoinApplication(Meteor.userId(), userId, appId);
  },
  leaveApplication: async function(appId){ //TODO check if used, if should be used or if sholud be replaced by removeFromApplication as it supports self apparently
    SimLog.path({appId});
    check(appId, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('view', 'app', appId, Meteor.user(), 399);
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return AppsFunctions.leaveApplication(Meteor.userId(), Meteor.userId(), appId);
  },
  removeFromApplication: async function(appId, userId){
    SimLog.path({appId, userId});
    check(appId, String);
    check(userId, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');

    if(userId == Meteor.userId())
      SystemRoles.checkHasRight('view', 'app', appId, Meteor.user(), 400);
    else
      SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 401);

    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return AppsFunctions.removeFromApplication(Meteor.userId(), userId, appId);
  },
  updateAppName: async function(appId, name, lang){
    SimLog.path({appId});
    check(appId, Match.DocumentId);
    check(name, String);
    check(lang, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 402);
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return AppsFunctions.updateAppName(Meteor.userId(), Meteor.userId(), appId, name, lang);
  },
  updateAppIcon: async function(appId, details){
    SimLog.path({appId});
    check(appId, Match.DocumentId);
    check(details, Match.Maybe(Object));

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 403);
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return AppsFunctions.updateAppIcon(Meteor.userId(), Meteor.userId(), appId, details);
  },
  migrateLanguage: async function(appId, oldLang, newLang){
    SimLog.path({appId, oldLang, newLang});
    check(appId, Match.DocumentId);
    check(oldLang, String);
    check(newLang, String);

    const { SystemRoles } = await import('/imports/security/systemRoles.js');
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 404);
    const { AppsFunctions } = await import('/imports/app/client/appFunctions.js');

    return await AppsFunctions.migrateLanguage(Meteor.userId(), Meteor.userId(), appId, oldLang, newLang);
  }
});
