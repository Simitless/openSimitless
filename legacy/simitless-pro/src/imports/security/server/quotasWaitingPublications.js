import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { LandingsPublished } from '/imports/database/collections/landings.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publishComposite("app.quotasWaiting", function(urlid){
  SimLog.publish(this, {urlid});
  try{
    check(urlid, String);

    const appFind = Applications.findFromUrlId(urlid, {fields: {_id: 1}});
    check(appFind, Object);
    check(appFind._id, Match.DocumentId);
    SystemRoles.checkHasRight('view', 'app', appFind._id, this.userId, 277);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Applications.find({_id: appFind._id }, {fields: {icon: 1, _id: 1, urlid: 1, pastid: 1, domains: 1, orgId: 1, open: 1, on:1, listed: 1, waiting: 1, lang: 1, langs: 1, i18n: 1 }}); //{fields: {_id: 1, urlid: 1, pastid: 1, products: 1, orgId: 1, datatypes: 1, open: 1, on:1, dashboards: 1, listed: 1, lang: 1, langs: 1, i18n: 1 }}
      },
      children: [
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Workspaces.find({_id: app.orgId}, {fields: {_id: 1, name: 1, lang :1, icon: 1, billing: 1, wl: 1, on: 1, urlid: 1, sessions: 1, waiting: 1, billUsr: 1}}); }, //billing: 1,
          children: [
            {find: function(workspace){  check(workspace, Match.ObjectIncluding({_id: Match.DocumentId})); return Meteor.users.find({_id: workspace.billUsr}, {fields: {_id: 1, "profile.name": 1, username: 1}}); }, },
          ]},
        { find: function(app){  check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return LandingsPublished.find({appId: app._id}, {fields: {appId: 1, orgId: 1, i18n: 1, _id: 1, }}); }},
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
