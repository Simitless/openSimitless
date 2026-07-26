import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Quotas } from '/imports/tools/quotas/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { HistorySessions } from '/imports/database/collections/usershistory.js';
import { Applications } from '/imports/database/collections/applications.js';
import { InternalNotifications } from '/imports/notifications/server/internalNotify.js';
import { UserStatus } from '/imports/tools/userStatus/server/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import throwError from '/imports/tools/throwError.js';

Meteor.methods({
  setAppCheckQuotaAllows: function (appUrlId) {

    SimLog.path({appUrlId});
    check(appUrlId, String);
    check(this.connection, Object);

    const currSession = UserStatus.connections.findOne({ _id: this.connection.id });
    const app = Applications.findFromUrlId(appUrlId, {fields: {_id: 1, orgId: 1, sessions: 1, waiting: 1, open: 1, market: 1, passProtect: 1}});

    if(app){
      if(SystemRoles.hasRight('view', 'app', app._id, Meteor.user(), 422)){
        // if the connection already has access, just return true and do nothing
        if(app.sessions && !!~app.sessions.indexOf(currSession._id)){
          console.log("==> ACCESS GRANTED already allowed");
          return true;
        }

        const workspace = Workspaces.findOne({appIds: app._id },{fields: {_id: 1, urlid: 1, name: 1, lang :1, on: 1, billing: 1, appIds: 1, sessions: 1, waiting: 1, billUsr: 1, markDel: 1}});
        if(workspace){
          // build quotas
          const peakQuota = Quotas.peakSessionsQuotas(workspace.billing)
                /*+bonus*/ + ((app.open && 5) || 0) + ((app.market && -2) || 0) + ((app.passProtect && 5) || 0) ;

          // the user was already waiting and the app has no more access slots, refuse access still
          if(app.waiting && workspace.sessions && !!~app.waiting.indexOf(currSession._id) && workspace.sessions.length >= peakQuota){
            console.log("==> ACCESS REFUSED already waiting, no more space");
            return false;
          }
            //else clean up waiting or session if there is any present
          Applications.update({$or: [{sessions: currSession._id},{waiting: currSession._id}]}, { $pull: { sessions: currSession._id, waiting: currSession._id} }, {multi: true});
          Workspaces.update({$or: [{sessions: currSession._id},{waiting: currSession._id}]}, { $pull: { sessions: currSession._id, waiting: currSession._id}}, {multi: true});

        //check access is allowable
          // update peak log if numbers are peak
          if (workspace.sessions && workspace.sessions.length > workspace.billing.peakUsrs){
            console.log("NEW PEAK SESSION USAGE",  workspace._id, "to", workspace.sessions.length, "from" ,workspace.billing.peakUsrs);
            Workspaces.update({ _id: workspace._id }, { $set: { "billing.peakUsrs": workspace.sessions.length } }); // more users than previous peak, update it in db
          }

          // can user access? if not or close to not being able to, notify admin
          if (workspace.sessions && workspace.sessions.length >= peakQuota) {

            Meteor.defer(()=>{
              InternalNotifications.notifyRole("org-billing", workspace._id, 'notify_send_too_many_users', {ws_name: workspace.name, ws_urlid: workspace.urlid}, "critical", "userOverQuota");

              //update records
              // if(currSession.currentApp != app._id){ // if new App different from past one
              if (currSession.currentApp) { //if there was a past app
                UserStatus.connections.update({ _id: currSession._id}, {$addToSet: {appHistory: currSession.currentApp}, $set: {currentApp: app._id}});
              } else { //if without any past app
                UserStatus.connections.update({_id: currSession._id}, {$set: { currentApp: app._id}});
              }

              // add to waiting list
              Applications.update({_id: app._id}, {$addToSet: {waiting: currSession._id}});
              Workspaces.update({_id: app.orgId}, {$addToSet: {waiting: currSession._id}});
            });
            // }
            console.log("==> ACCESS REFUSED no space");
            return false;
          }else{
            Meteor.defer(()=>{
              if(workspace.sessions && workspace.sessions.length >= Quotas.sessionsQuotas(workspace.billing)){  //in case we exceed current tier quotas but still are under peak tolerance, we still connect BUT we inform org admin
                InternalNotifications.notifyRole("org-billing", workspace._id, 'notify_send_too_many_users', {ws_name: workspace.name, ws_urlid: workspace.urlid}, "critical", "userOverQuota");
              }

              //update records
              // if(currSession.currentApp != app._id){ // if new App different from past one
              if (currSession.currentApp) { //if there was a past app
                UserStatus.connections.update({ _id: currSession._id}, {$addToSet: {appHistory: currSession.currentApp}, $set: {currentApp: app._id}});
              } else { //if without any past app
                UserStatus.connections.update({_id: currSession._id}, {$set: { currentApp: app._id}});
              }
              // add to session and remove remaining waiting
              Applications.update({_id: app._id}, {$addToSet: {sessions: currSession._id}}); //, $pull: {waiting: currSession._id}
              Workspaces.update({_id: app.orgId}, {$addToSet: {sessions: currSession._id}}); //, $pull: {waiting: currSession._id}
            });
            // }
            console.log("==> ACCESS GRANTED space available");
            return true;
          }
        }
      }else {
        return false;
      }
    }else{
      throwError(5111, {identifier: appUrlId});
    }
  },
  resetAppCheck: function () {
    SimLog.path({connectionId: this && this.connection && this.connection.id});
    check(this.connection, Object);
    this.unblock();
    if(this.connection && this.connection.id){
      const currSession = UserStatus.connections.findOne({ _id: this.connection.id });
      const userStatusFilter = {$unset: { currentApp: null } };
      if (currSession.currentApp) { // build history if necessary
        userStatusFilter["$addToSet"] = { appHistory: currSession.currentApp };
      }
      UserStatus.connections.update({ _id: currSession._id }, userStatusFilter);

      // update apps and workspaces tracking
      Applications.update({$or: [{sessions: currSession._id},{waiting: currSession._id}]}, { $pull: { sessions: currSession._id, waiting: currSession._id} }, {multi: true});
      Workspaces.update({$or: [{sessions: currSession._id},{waiting: currSession._id}]}, { $pull: { sessions: currSession._id, waiting: currSession._id}}, {multi: true});

      // update history
      const connection = UserStatus.connections.findOne({ _id: this.connection.id });
      connection.id = connection._id;
      HistorySessions.upsert({id: connection._id}, {$set: _.omit(connection,"_id")});
    }else{
      console.warn("resetAppCheck called with no connection info", this);
    }
  }
});
