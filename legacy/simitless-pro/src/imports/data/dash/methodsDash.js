import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { SystemRoles } from '/imports/security/systemRoles.js';

//console.log("LOAD methodsDash.js");

export const DashFunctions = {
  createDash: function (callerId, userId, dashContext) {
    SimLog.path({callerId, userId, dashContext});
    check(dashContext, Object);

    const modDate = (new Date()).toISOString();
    const newDash = {
      name: (dashContext.name)? dashContext.name: Locale.translate('app_view_dashboard'),
      on:  modDate,
      by: userId,
      mod: modDate,
      modby: userId,
      appId: dashContext.appId,
      orgId: dashContext.orgId,
      graphs: (dashContext.graphs)? dashContext.graphs:[],
    }

    return Dashboards.insert(newDash);
  },
  removeDash: function (callerId, userId, dashId) {
    SimLog.path({callerId, userId, dashId});

    var dashObject = Dashboards.findOne({_id: dashId});
    if(dashObject){
      return Dashboards.remove({_id: dashId});
    }
    return true;
  },
}


Meteor.methods({
  createDash: function (dashContext) {
    SimLog.path({dashContext});
    check(dashContext, Object);
    SystemRoles.checkHasRight('create', 'dash', dashContext.appId, Meteor.user(), 356);

    return DashFunctions.createDash(Meteor.userId(), Meteor.userId(), dashContext);
  },
  removeDash: function (dashId) {
    SimLog.path({dashId});
    check(dashId, String);

    var dashObject = Dashboards.findOne({_id: dashId});

    if(dashObject){
      SystemRoles.checkHasRight('delete', 'dash', dashObject.appId, Meteor.user(), 357);
      return DashFunctions.removeDash(Meteor.userId(), Meteor.userId(), dashId);
    }
  },
});
