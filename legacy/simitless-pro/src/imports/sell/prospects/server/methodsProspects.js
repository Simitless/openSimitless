import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Prospects } from '/imports/database/collections/prospects.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.methods({
  newProspect: function (appId, email, planId) {
    SimLog.path({appId, email, planId});
    check(appId, String);
    check(email, String);
    check(planId, Match.OneOf(String, null, undefined));
    const user = Meteor.users.findOne({emails: { $elemMatch: { address: email}}});

    if(Applications.findOne({_id: appId},{fields: {_id: 1}})){
      var newProsp = {
        appId: appId,
        email: email,
        origin: "landing",
        on:  (new Date()).toISOString(),
      }

      if(planId) newProsp.plan = planId;
      if(user) newProsp.user = user._id;
      if(Meteor.userId()) newProsp.by = Meteor.userId();

      Prospects.insert(newProsp);
    }

    return !user; //if there is a user, the page will redirect to login, else, will redirect to signup after a logout
  },
  newSimitlessProspect: function (email) {
    SimLog.path({email});
    check(email, String);
    var user = Meteor.users.findOne({emails: { $elemMatch: { address: email}}});

    const newProsp = {
      email: email,
      origin: "simitless",
      on:  (new Date()).toISOString(),
      ip:  this.connection.httpHeaders["x-forwarded-for"],
      httpHeaders: this.connection.httpHeaders,
    }
    if(user) newProsp.user = user._id;
    if(Meteor.userId()) newProsp.by = Meteor.userId();
    return Prospects.insert(newProsp);
  },
  removeProspect: function (prospectId) {
    SimLog.path({prospecId});
    check(prospectId, String);

    const prospect = Prospects.findOne(prospectId);
    if(prospect){
      if(prospect.appId){
        const app = Applications.findOne(prospect.appId);
        if(app){
          if(SystemRoles.hasRight('prospects','app', app._id, Meteor.userId(), 641)){
            Prospects.remove(prospectId);
          }
        }
      }else if((SystemRoles.isInSystemRole(Meteor.userId(), 'simitless-prospects'))){
        Prospects.remove(prospectId);
      }
    }

  },
});
