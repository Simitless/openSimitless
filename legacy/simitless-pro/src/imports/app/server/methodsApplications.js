import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { GraphFunctions } from '/imports/data/graph/methodsGraphs.js';
import { DashFunctions } from '/imports/data/dash/methodsDash.js';
import { LandingFunctions } from '/imports/sell/landing/methodsLanding.js';
import { ProductFunctions } from '/imports/sell/product/methodsProducts.js';
import { WorkflowFunctions } from '/imports/workflows/methodsWorkflows.js';
import { TypeFunctions } from '/imports/app/server/methodsTypes.js';
import { RolesFunctions } from '/imports/security/methodsRolesUsers.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Workflows, WorkflowsHistory, WorkflowSteps, WorkflowStepsHistory, WorkflowRun } from '/imports/database/collections/workflows.js';
import { Types, TypesHistory } from '/imports/database/collections/types.js';
import { Products, ProductsHistory, ProductSub } from '/imports/database/collections/products.js';
import { Landings, LandingsHistory, LandingsPublished } from '/imports/database/collections/landings.js';
import { Graphs, GraphsHistory, GraphSeries, GraphSeriesHistory } from '/imports/database/collections/graphs.js';
import { Dashboards, DashboardsHistory } from '/imports/database/collections/dashboards.js';
import { Applications, ApplicationsHistory } from '/imports/database/collections/applications.js'
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';

import { InternalNotifications } from '/imports/notifications/server/internalNotify.js';
import { FileToolsServer } from '/imports/tools/uploadZone/server/fileTools.js';
import { saltHashPassword } from  '/imports/app/tools/server/saltHashPassword.js';
import {check, Match} from '/imports/security/extendCheck.js';

import '/imports/tools/deployDate/server/deployDate.js';

// import sass from 'node-sass'; // import directly as it is on server side only here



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


    //add the application to the user profile
    RolesFunctions.addRoleToUser(userId, SystemRoles.defaultAdminRole, appId);
    RolesFunctions.addRightToUser(userId, SystemRoles.defaults.appcreator, appId);

    //add the application to the workspace
    Workspaces.update({_id: wsId}, {$addToSet: {appIds: appId }});

    SimLog.dev("done creating app", appId, urlid, ws.name);

    return {urlid, _id: appId}; // if this is the server returning a value, the client will then redirect using a callback. for the client replying, it should say "loading"

  },
  deleteApplication: async function(callerId, userId, appId, {keepEmpty = false} = {}){
    SimLog.path({callerId, userId, appId});

    const appdata = Applications.findOne({_id: appId});

    if(appdata){
      // let's start by marking the app for deletion to avoid displaying it as it can take a little while

      Applications.update({_id: appId}, {$set: {deleting: true}});

      // now, let's go, delete everything

      var dashboards = Dashboards.find({appId: appId}).fetch();
      if(dashboards){
        for(let i = 0; i< dashboards.length; i++){
          SimLog.dev("deleting dashboards", dashboards[i]);
          DashFunctions.removeDash(callerId, userId, dashboards[i]._id); //TODO, also delete user rights there
        }
      }

      var graphs = Graphs.find({appId: appId}).fetch();
      if(graphs){
        for(let i = 0; i< graphs.length; i++){
          SimLog.dev("deleting graphs", JSON.stringify(graphs[i]));
          GraphFunctions.removeGraph(callerId, userId, graphs[i]._id); //TODO, also delete user rights there
        }
      }

      var workflows = Workflows.find({appId: appId}).fetch();
      if(workflows){
        for(let i = 0; i< workflows.length; i++){
          SimLog.dev("deleting workflows", workflows[i]);
          WorkflowFunctions.removeWorkflow(callerId, userId, workflows[i]._id); //TODO, also delete user rights there
        }
      }

      var products = Products.find({appId: appId},{fields: {_id: 1}}).fetch();
      if(products){
        for(let i = 0; i< products.length; i++){
          SimLog.dev("deleting products", products[i]);
          await ProductFunctions.deleteProduct(callerId, userId, products[i]._id); //TODO, also delete user rights there
        }
      }

      var landings = Landings.find({appId: appId}).fetch();
      if(landings){
        for(let i = 0; i< landings.length; i++){
          SimLog.dev("deleting landing", landings[i]);
          LandingFunctions.deleteLanding(callerId, userId, landings[i]._id); //TODO, also delete user rights there
        }
      }

      if(appdata.datatypes){
        for(let i = 0; i< appdata.datatypes.length; i++){
          SimLog.dev("deleting type", appdata.datatypes[i]);
          await TypeFunctions.deleteType(callerId, userId, appdata.datatypes[i]); //TODO, also delete user rights there
        }
      }

      //delete roles fully, erase every trace if it.
      if(!keepEmpty){
        Meteor.users.update({["roles."+appId]: {$exists: true}}, {$unset: {["roles."+appId]: null}},{multi: true});
        Workspaces.update({_id: appdata.orgId }, {$pull: {appIds: appId }} );
        Applications.remove({_id: appId});
      }else return appId;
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
       InternalNotifications.notifyRole("app-rights", app._id, 'notify_send_user_joined_app', {user_name: user.profile.name, user_username: user.profile.username, app_name: Locale.field(app, 'name', app, user.profile.lang)}, "success");
     }else{
       Applications.update( {_id: appId}, {$addToSet : {reqUsr: userId }});
       InternalNotifications.notifyRole("app-rights", app._id, 'notify_send_user_requested_join', {user_name: user.profile.name, user_username: user.profile.username, app_name: Locale.field(app, 'name', app, user.profile.lang || Locale.defaultLanguage), app_urlid: app.urlid}, "success");
     }
    }
  },
  validateJoinApplication: function(callerId, userId, appId){
    SimLog.path({callerId, userId, appId, userId});

    const app = Applications.findOne({_id: appId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1, urlid: 1, lang: 1, i18n:1, orgId: 1, open: 1}});
    const ws = Workspaces.findOne({_id: app.orgId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1}})
    const user = Meteor.users.findOne({_id: userId}, {fields: {profile: 1}});

    if(app && ws && user){
      if(app.defRights && app.defRights.length > 0){
        RolesFunctions.addRight(callerId, user._id, app.defRights, app._id);
      }
      if(app.defRoleGroup && app.defRoleGroup.length > 0){
        Meteor.users.update({_id: user._id}, {$set: {['roleGroup.'+app._id]: app.defRoleGroup}});
      }
      if(ws.defRights && ws.defRights.length > 0){
        RolesFunctions.addRight(callerId, user._id, ws.defRights, ws._id); // add the user to the workspace as well as app
      }
      if(ws.defRoleGroup && ws.defRoleGroup.length > 0){
        Meteor.users.update({_id: user._id}, {$set: {['roleGroup.'+ws._id]: ws.defRoleGroup}});
      }
      Applications.update({_id: appId}, {$pull : {reqUsr: userId }});

      const lang = (user.profile.lang || Locale.defaultLanguage);
      Meteor.call("addNotification", {
        from: 'admin',
        to: userId,
        status: "success",
        message: Locale.translate('notify_send_request_join_app_accepted', {"app_name": Locale.field(app, 'name', app, lang), "app_url": '/'+lang+'/a/'+app.urlid}, lang),
      });
    }
  },
  rejectJoinApplication: function(callerId, userId, appId){ //TODO check has the rights
    SimLog.path({callerId, userId, appId, userId});

    const app = Applications.findOne({_id: appId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1, lang: 1, i18n: 1, orgId: 1}});
    const user = Meteor.users.findOne({_id: userId}, {fields: {profile: 1}});

    if(app && user){
      Applications.update( {_id: appId}, {$pull : {reqUsr: userId }});

      const lang = user.profile.lang || Locale.defaultLanguage;
      Meteor.call("addNotification", {
        from: 'admin',
        to: userId,
        status: "warning",
        message: Locale.translate('notify_send_request_join_app_rejected', {"app_name": Locale.field(app, 'name', app, lang), "lang": lang}, (user.profile.lang || Locale.defaultLanguage))
      });
    }
  },
  leaveApplication: function(callerId, userId, appId){ //TODO check if used, if should be used or if sholud be replaced by removeFromApplication as it supports self apparently
    SimLog.path({callerId, userId, appId});

    const ret = AppsFunctions.removeFromApplication(callerId, userId, appId);
    const app = Applications.findOne({_id: appId});
    const user = Meteor.users.findOne({_id: userId});

    if(ret) InternalNotifications.notifyRole("app-rights", app._id, 'notify_send_user_left_app' , {user_name: user.profile.name, user_username: user.profile.username, app_name: Locale.field(app, 'name', app, user.profile.lang || Locale.defaultLanguage)}, "info");
    return ret;
  },
  removeFromApplication: function(callerId, userId, appId){
    SimLog.path({callerId, userId, appId, userId});
    const app = Applications.findOne({_id: appId}, {fields: {i18n: 1, lang: 1, orgId: 1}});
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

      Meteor.call("addNotification", {
        from: 'admin',
        to: user._id,
        status: "info",
        message: Locale.translateForUser (user, 'notify_send_no_longer_member', {"app_name": Locale.field(app, 'name', app, user.profile.lang || Locale.defaultLanguage)})
      });
    }

    return true;
  },
  updateAppIcon: function(callerId, userId, appId, details){
    SimLog.path({callerId, userId, appId, userId});
    check(appId, Match.DocumentId);
    check(details, Match.Maybe(Object));

    // remove previous icon if any exists
    const app = Applications.findOne(appId, {fields: {orgId: 1, icon: 1}});
    if(app && app.icon){
        FileToolsServer.removeS3Document(app.orgId, app.icon);
    }

    //update the record or delete it if nothing new
    if(details){
      return Applications.update({ _id: appId}, {$set: {icon: details, mod: (new Date()).toISOString(), modby: Meteor.userId() }});
    }else{
      return Applications.update({ _id: appId}, {$unset: {icon: null}, $set: {mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }
  },
  addAppScreenshot: function(callerId, userId, appId, details){
    SimLog.path({callerId, userId, appId, userId});
    check(appId, Match.DocumentId);
    check(details, Object);

    return Applications.update({ _id: appId}, {$push: {screenshot: details}, $set: {mod: (new Date()).toISOString(), modby: Meteor.userId() }});
  },
  deleteAppScreenshot: function(callerId, userId, appId, screenshotkey){
    SimLog.path({callerId, userId, appId, userId});
    check(appId, Match.DocumentId);
    check(screenshotkey, String);

    const app = Applications.findOne({_id: appId, "screenshot.key": screenshotkey}, {fields: {orgId: 1, screenshot: 1}});
    if(app && app.screenshot){
      for (let screenshot of app.screenshot) {
        if(screenshot && screenshot.key === screenshotkey){
          FileToolsServer.removeS3Document(app.orgId, screenshot);
          return Applications.update({ _id: appId}, {$pull: {screenshot: {key: screenshotkey}}, $set: {mod: (new Date()).toISOString(), modby: Meteor.userId() }});
        }
      }
    }
  },
  updateAppCss: function(callerId, userId, appId, css){
    SimLog.path({callerId, userId, appId, css});
    check(appId, Match.DocumentId);
    check(css, Match.OptionalOrNull(String));

    if(css){

      return Applications.update({ _id: appId}, {$set: {css: css.replace(/\/\/[^\s]+/g, '')/*replace // to avoid URLS from being injected*/, mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }else{
      return Applications.update({ _id: appId}, {$unset: {css: null}, $set: {mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }
  },
  // updateAppScss: function(callerId, userId, appId, scss){
  //   SimLog.path({callerId, userId, appId});
  //   check(appId, Match.DocumentId);
  //   check(scss, Match.OptionalOrNull(String));
  //
  //   if(scss){
  //     const compiledSCSS = sass.renderSync({data: scss}); // errors are thrown back to client //TODO test
  //     compiledSCSS.original = scss;
  //     return Applications.update({ _id: appId}, {$set: {scss: compiledSCSS, mod: (new Date()).toISOString(), modby: Meteor.userId()}});
  //   }else{
  //     return Applications.update({ _id: appId}, {$unset: {scss: null}, $set: {mod: (new Date()).toISOString(), modby: Meteor.userId()}});
  //   }
  // },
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
  migrateLanguage: function(callerId, userId, appId, oldLang, newLang){
    SimLog.path({callerId, userId, appId, oldLang, newLang});
    check(appId, Match.DocumentId);
    check(oldLang, String);
    check(newLang, String);

    Types.find({appId: appId}, {fields: {i18n: 1}}).forEach((o)=>{
      Types.update({_id: o._id}, {$set: {["i18n."+newLang]: o.i18n[oldLang]}, $unset: {["i18n."+oldLang]: null}});
    });

    Products.find({appId: appId}, {fields: {i18n: 1}}).forEach((o)=>{
      Products.update({_id: o._id}, {$set: {["i18n."+newLang]: o.i18n[oldLang]}, $unset: {["i18n."+oldLang]: null}});
    });

    Landings.find({appId: appId}, {fields: {i18n: 1}}).forEach((o)=>{
      Landings.update({_id: o._id}, {$set: {["i18n."+newLang]: o.i18n[oldLang]}, $unset: {["i18n."+oldLang]: null}});
    });

    LandingsPublished.find({appId: appId}, {fields: {i18n: 1}}).forEach((o)=>{
      LandingsPublished.update({_id: o._id}, {$set: {["i18n."+newLang]: o.i18n[oldLang]}, $unset: {["i18n."+oldLang]: null}});
    });

    Applications.find({_id: appId}, {fields: {i18n: 1}}).forEach((o)=>{
      Applications.update({_id: o._id}, {$set: {["i18n."+newLang]: o.i18n[oldLang]}, $unset: {["i18n."+oldLang]: null}});
    });
  },
  exportApplication: function(callerId, userId, appId, options = {inclData: true, inclFiles: true, inclHistory: false, beautifyCode: true}){
    SimLog.path({callerId, userId, appId});
    check(options, { inclData: Boolean, inclFiles: Boolean, inclHistory: Boolean, beautifyCode: Boolean});

    const app = Applications.findOne({_id: appId}, {sort:{order: 1}});
    const typeIds = Types.find({appId: appId, sub: {$exists: true}}, {fields: {_id: 1}, sort: {order: 1}}).fetch().map(type => type._id);

    const exp = {
      meta: {
        editor: "Simitless",
        origin: 'https://simitless.com/'+app.lang+'/a/'+app.urlid+'/',
        version: Meteor.call("lastDeployedDate"),
        typesObjectsList: typeIds,
        filesTypes: Types.find({appId: appId, as: {$in: SystemFields.getFieldTypesStoredAs(['file','array.file'])}}, {fields: {_id: 1}, sort: {order: 1}}).fetch().map(type => type._id),
        options
      },

      application: app,
    };

    if(options.inclHistory) exp.applicationHistory = ApplicationsHistory.find({appId: appId}).fetch();

    exp.types = Types.find({appId}).fetch();
    if(options.inclHistory) exp.typesHistory = TypesHistory.find({appId}).fetch();

    const dataPerspectives = _.object(_.compact(typeIds.map((typeId)=>{
      const dss = SavedPerspectives.find({typeId}).fetch();
      return dss && [typeId, dss] || null;
    })));
    if(_.keys(dataPerspectives).length > 0) exp.dataPerspectives = dataPerspectives;

    const printModels = _.object(_.compact(typeIds.map((typeId)=>{
      const pms = TransformModels.find({typeId}).fetch();
      return pms && [typeId, pms] || null;
    })));
    if(_.keys(printModels).length > 0) exp.printModels = printModels;

    const workflows = Workflows.find({appId: appId}).fetch()
    if(workflows.length > 0){
      exp.workflows = workflows;
      if(options.inclHistory) exp.workflowsHistory = WorkflowsHistory.find({appId: appId}).fetch();

      const workflowSteps = WorkflowSteps.find({appId: appId}).fetch();
      if(workflowSteps.length > 0){
        exp.workflowSteps = workflowSteps;
        if(options.inclHistory) exp.workflowStepsHistory = WorkflowStepsHistory.find({appId: appId}).fetch();
      }

      const workflowRun = WorkflowRun.find({appId: appId}).fetch();
      if(workflowRun.length > 0) exp.workflowRun = workflowRun;
    }

    const products = Products.find({appId: appId}).fetch();
    if(products.length > 0){
      exp.products = products;
      if(options.inclHistory) exp.productsHistory = ProductsHistory.find({appId: appId}).fetch();
      const productSub = ProductSub.find({appId: appId}).fetch();
      if(productSub.length > 0) exp.productSub = productSub;
    }

    const landings = Landings.find({appId: appId}).fetch();
    if(landings.length > 0) {
      exp.landings = landings;
      if(options.inclHistory) exp.landingsHistory = LandingsHistory.find({appId: appId}).fetch();
      const landingsPublished = LandingsPublished.find({appId: appId}).fetch();
      if(exp.landingsPublished){
        exp.landingsPublished = landingsPublished;
      }
    }

    const graphs = Graphs.find({appId: appId}).fetch();
    if(graphs.length > 0){
      exp.graphs = Graphs.find({appId: appId}).fetch();
      if(options.inclHistory) exp.graphsHistory = GraphsHistory.find({appId: appId}).fetch();
      const graphSeries = GraphSeries.find({appId: appId}).fetch();
      if(graphSeries.length > 0){
        exp.graphSeries = graphSeries;
        if(options.inclHistory) exp.graphSeriesHistory = GraphSeriesHistory.find({appId: appId}).fetch();
      }

      const dashboards = Dashboards.find({appId: appId}).fetch();
      if(dashboards.length > 0){
        exp.dashboards = dashboards;
        if(options.inclHistory) exp.dashboardsHistory = DashboardsHistory.find({appId: appId}).fetch();
      }
    }

    // console.log("TOTAL EXPORT", exp);
    return exp;
  },

  exportApplicationData: function(callerId, userId, typeId){
    SimLog.path({callerId, userId, typeId});
    // const data =
    return DataManager.getCollection(typeId).find().fetch();
    // console.log("get data from typeId", typeId, data.length);
    // return data;
  },

  setOpenPassphrase: function(callerId, userId, appId, pass){
    SimLog.path({callerId, userId, appId});
    const app = Applications.findOne({_id: appId}, {fields: {_id: 1, passNoCase: 1}});
    if(app){
      const securePass = saltHashPassword(app.passNoCase? (pass && pass.length > 0 && pass.toLowerCase().replace(/\s/,'')) : pass);
      // console.log("setOpenPassphrase", securePass);
      Applications.update({_id: appId}, {$set: {pass: securePass}});
    }
  },
  guestsGainAccess: function(callerId, userId, appId, {pass, name, phone, email}){
    SimLog.path({callerId, userId, appId});
    const app = Applications.findOne({_id: appId}, {fields: {passProtect: 1, passNoCase: 1, pass: 1, defRights: 1, defRoleGroup: 1, roleGroups: 1, urlid: 1, lang: 1, i18n:1, orgId: 1, open: 1, _id: 1, i18n: 1, lang: 1, urlid: 1, pastid: 1, domains: 1, open: 1, passProtect: 1, requireName: 1, optionalName: 1, requireEmail: 1, optionalEmail: 1, requirePhone: 1, optionalPhone: 1, addToWorkspace: 1}});

    if(
      app && app.open
      && ( !app.passProtect || (app.passProtect && (app.pass.hash == (saltHashPassword(app.passNoCase? (pass && pass.length > 0 && pass.toLowerCase().replace(/\s/,'')) : pass, app.pass.salt).hash))))
      && ( !app.requireName || (app.requireName && !_.isEmpty(name)))
      && ( !app.requireEmail || (app.requireEmail && !_.isEmpty(name)))
      && ( !app.requirePhone || (app.requirePhone && !_.isEmpty(name)))
    ){
      console.log("GUESTS GRANTED ACCESS OPEN APP", userId, appId);
      const user = Meteor.users.findOne({_id: userId}, {fields: {roleGroup: 1, profile: 1, emails: 1}});
      if(user){
        //record name, email, phone for app admin, if needed
        //if user has no name on account, add it to the account
        //if user has no email on account, add it to the account
        if(app.requireName && name && user.profile && user.profile.name != name){
          Meteor.call("updateSetting", "user", userId, 'profile.name', name);
        }
        if(app.requirePhone && phone && user.profile && user.profile.phone != phone){
          Meteor.call("updateSetting", "user", userId, 'profile.phone', phone);
        }
        if(app.requireEmail && email && !_.findWhere(user.emails, {address: email})){
            check(email, Match.EMail);
            Accounts.addEmail(userId, email);
            Accounts.sendVerificationEmail(userId, email);
        }

        //TODO custom fields?

        // by default GUESTS DON'T GET RIGHTS TO WORKSPACE unless the app says so, THEY'LL NEED TO REMEMBER THE URL ON THEIR OWN
        if(app.addToWorkspace){
          const ws = Workspaces.findOne({_id: app.orgId}, {fields: {defRights: 1, defRoleGroup: 1, roleGroups: 1, name: 1, wl: 1, lang: 1}})
          if(ws){
            RolesFunctions.addRightToUser(userId, ws.defRights, ws._id); // add the user to the workspace as well as app
            RolesFunctions.addRoleToUser(userId, ws.defRoleGroup, ws._id);
          }
        }

        // add roles from app
        RolesFunctions.addRightToUser(userId, app.defRights, app._id);
        RolesFunctions.addRoleToUser(userId, app.defRoleGroup, app._id);

        //add rights for types, worflows, dashboards
        const types = Types.find({appId: app._id, override: true, $or: [{defRights: {$exists: true}}, {defRoleGroup: {$exists: true}}]}, {fields: {_id: 1, appId: 1, override: 1, defRights: 1, defRoleGroup: 1}}).fetch();
        for(const type of types) {
          RolesFunctions.addRightToUser(userId, type.defRights, type._id); // add the user to the workspace as well as app
          RolesFunctions.addRoleToUser(userId, type.defRoleGroup, type._id);
        }

        const workflows = Workflows.find({appId: app._id, override: true, $or: [{defRights: {$exists: true}}, {defRoleGroup: {$exists: true}}]}, {fields: {_id: 1, appId: 1, override: 1, defRights: 1, defRoleGroup: 1}}).fetch();
        for(const workflow of workflows) {
          RolesFunctions.addRightToUser(userId, workflow.defRights, workflow._id); // add the user to the workspace as well as app
          RolesFunctions.addRoleToUser(userId, workflow.defRoleGroup, workflow._id);
        }

        const dashboards = Dashboards.find({appId: app._id, override: true, $or: [{defRights: {$exists: true}}, {defRoleGroup: {$exists: true}}]}, {fields: {_id: 1, appId: 1, override: 1, defRights: 1, defRoleGroup: 1}}).fetch();
        for(const dashboard of dashboards) {
          RolesFunctions.addRightToUser(userId, dashboard.defRights, dashboard._id); // add the user to the workspace as well as app
          RolesFunctions.addRoleToUser(userId, dashboard.defRoleGroup, dashboard._id);
        }

        if(name || phone || email){
          try{
            Prospects.insert({
              appId: app._id,
              name, phone, email,
              origin: "openApp",
              on:  (new Date()).toISOString(),
              user: user._id,
              by: Meteor.userId(),
            });
          }catch(error){
            console.error(error);
          }
        }

        return true;
      } // user not found, fail silently
    }else{
      console.log("GUESTS NOT GRANTED ACCESS TO OPEN APP", userId, appId);
    }
    return false;
  }
}

Meteor.methods({
  createApplication: function(appName, wsId){
    SimLog.path({appName, wsId});
    check(appName, String);
    check(wsId, String);
    SystemRoles.checkHasRight('create', 'app', wsId, Meteor.user(), 362);

    return AppsFunctions.createApplication(Meteor.userId(), Meteor.userId(), appName, wsId);
  },
  deleteApplicationContent: async function(appId){
    SimLog.path({appId});
    check(appId, String);
    SystemRoles.checkHasRight('delete', 'app', appId, Meteor.user(), 363);

    return await AppsFunctions.deleteApplication(Meteor.userId(), Meteor.userId(), appId, {keepEmpty: true});
  },
  deleteApplication: async function(appId){
    SimLog.path({appId});
    check(appId, String);
    SystemRoles.checkHasRight('delete', 'app', appId, Meteor.user(), 363);

    return await AppsFunctions.deleteApplication(Meteor.userId(), Meteor.userId(), appId);
  },
  requestJoinApplication: function(appId){
    SimLog.path({appId});
  	check(appId, String);
    SystemRoles.checkLogged();

    return AppsFunctions.requestJoinApplication(Meteor.userId(), Meteor.userId(), appId);
  },
  validateJoinApplication: function(appId, userId){
    SimLog.path({appId, userId});
    check(appId, String);
    check(userId, String);
    SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 364);

    return AppsFunctions.validateJoinApplication(Meteor.userId(), userId, appId);
  },
  rejectJoinApplication: function(appId, userId){ //TODO check has the rights
    SimLog.path({appId, userId});
    check(appId, String);
    check(userId, String);
    SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 365);

    return AppsFunctions.rejectJoinApplication(Meteor.userId(), userId, appId);
  },
  leaveApplication: function(appId){ //TODO check if used, if should be used or if sholud be replaced by removeFromApplication as it supports self apparently
    SimLog.path({appId});
    check(appId, String);
    SystemRoles.checkHasRight('view', 'app', appId, Meteor.user(), 366);

    return AppsFunctions.leaveApplication(Meteor.userId(), Meteor.userId(), appId);
  },
  removeFromApplication: function(appId, userId){
    SimLog.path({appId, userId});
    check(appId, String);
    check(userId, String);
    if(userId == Meteor.userId())
      SystemRoles.checkHasRight('view', 'app', appId, Meteor.user(), 367);
    else
      SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 394);

    return AppsFunctions.removeFromApplication(Meteor.userId(), userId, appId);
  },
  updateAppName: function(appId, name, lang){
    SimLog.path({appId});
    check(appId, Match.DocumentId);
    check(name, String);
    check(lang, String);
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 368);

    return AppsFunctions.updateAppName(Meteor.userId(), Meteor.userId(), appId, name, lang);
  },
  updateAppIcon: function(appId, details){
    SimLog.path({appId});
    check(appId, Match.DocumentId);
    check(details, Match.Maybe(Object));
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 369);

    return AppsFunctions.updateAppIcon(Meteor.userId(), Meteor.userId(), appId, details);
  },
  addAppScreenshot: function(appId, details){
    SimLog.path({appId});
    check(appId, Match.DocumentId);
    check(details, Object);
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 369);

    return AppsFunctions.addAppScreenshot(Meteor.userId(), Meteor.userId(), appId, details);
  },
  deleteAppScreenshot: function(appId, screenshotkey){
    SimLog.path({appId});
    check(appId, Match.DocumentId);
    check(screenshotkey, String);
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 369);

    return AppsFunctions.deleteAppScreenshot(Meteor.userId(), Meteor.userId(), appId, screenshotkey);
  },
  updateAppCss: function(appId, css){
    SimLog.path({appId, css});
    check(appId, Match.DocumentId);
    check(css, Match.OptionalOrNull(String));
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 409);

    return AppsFunctions.updateAppCss(Meteor.userId(), Meteor.userId(), appId, css);
  },
  // updateAppScss: function(appId, scss){
  //   SimLog.path({appId});
  //   check(appId, Match.DocumentId);
  //   check(scss, Match.OptionalOrNull(String));
  //   SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 370);
  //
  //   return AppsFunctions.updateAppScss(Meteor.userId(), Meteor.userId(), appId, scss);
  // },
  migrateLanguage: function(appId, oldLang, newLang){
    SimLog.path({appId, oldLang, newLang});
    check(appId, Match.DocumentId);
    check(oldLang, String);
    check(newLang, String);
    SystemRoles.checkHasRight('edit', 'app', appId, Meteor.user(), 371);

    return AppsFunctions.migrateLanguage(Meteor.userId(), Meteor.userId(), appId, oldLang, newLang);
  },
  exportApplication: function(appId, options){
    SimLog.path({appId, options});
    check(appId, String);
    check(options, Match.Maybe({ inclData: Match.Maybe(Boolean), inclFiles: Match.Maybe(Boolean), inclHistory: Match.Maybe(Boolean), beautifyCode: Match.Maybe(Boolean)}));
    SystemRoles.checkHasRight('export', 'app', appId, Meteor.user(), 429);

    return AppsFunctions.exportApplication(Meteor.userId(), Meteor.userId(), appId, options);
  },
  exportApplicationData: function(typeId){
    SimLog.path({typeId});
    check(typeId, String);

    const type = Types.findOne({_id: typeId}, {fields: {appId: 1}});
    SystemRoles.checkHasRight('export', 'app', type.appId, Meteor.user(), 429);

    return AppsFunctions.exportApplicationData(Meteor.userId(), Meteor.userId(), typeId);
  },
  importApplication: async function(appId){
    SimLog.path({appId});
    check(appId, String);
    SystemRoles.checkHasRight('import', 'app', appId, Meteor.user(), 430);
    throw new Meteor.Error("This feature is not available yet.");
    // return await AppsFunctions.importApplication(Meteor.userId(), Meteor.userId(), appId);
  },
  setOpenPassphrase: function(appId, pass){
    SimLog.path({appId});
    check(appId, String);
    check(pass, String);
    SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 428);

    return AppsFunctions.setOpenPassphrase(Meteor.userId(), Meteor.userId(), appId, pass);
  },
  guestsGainAccess: function(appId, {pass, name, phone, email}){
    SimLog.path({appId});
    check(appId, String);
    check(pass, Match.Maybe(String));
    check(name, Match.Maybe(String));
    check(phone, Match.Maybe(String));
    check(email, Match.Maybe(Match.EMail));
    // SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 431);

    return AppsFunctions.guestsGainAccess(Meteor.userId(), Meteor.userId(), appId, {pass, name, phone, email});
  },
});
