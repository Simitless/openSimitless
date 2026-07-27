import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
// import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Workflows } from '/imports/database/collections/workflows.js';
import { Types } from '/imports/database/collections/types.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { Invitations } from '/imports/database/collections/invitations.js';
import { Graphs } from '/imports/database/collections/graphs.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { Applications } from '/imports/database/collections/applications.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("app.openaccess", function (urlid) {
  SimLog.publish(this, {urlid});
  check(urlid, String);
  const app = Applications.findFromUrlId(urlid, {query: {open: true}, fields: {_id: 1, orgId: 1, open: 1}});

  try{
    if(app && app._id && app.orgId && app.open){
      console.log(urlid, "=> APP IS OPEN");
      return [
        Applications.find({_id: app._id}, {fields: {_id: 1, i18n: 1, lang: 1, urlid: 1, pastid: 1, domains: 1, open: 1, passProtect: 1, requireName: 1, optionalName: 1, requireEmail: 1, optionalEmail: 1, requirePhone: 1, optionalPhone: 1, addToWorkspace: 1, linked: 1, wl: 1, icon: 1, nobread: 1, nofoot: 1, color: 1, greyhead: 1, orgId: 1}}),
        Workspaces.find({_id: app.orgId}, {fields: {name: 1, wl: 1, referrer: 1, domains: 1, icon: 1, lang: 1}})
      ];
    }else{
      // Could not find open app in \"app.openaccess\" publication",
      console.log(urlid, "=> APP IS PRIVATE");
      this.ready();
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("app.view", function(urlid){
  SimLog.publish(this, {urlid});
  try{
    check(urlid, String);

    const appFind = Applications.findFromUrlId(urlid, {fields: {_id: 1}});
    check(appFind, Object);
    check(appFind._id, Match.DocumentId);
    SystemRoles.checkHasRight('view', 'app', appFind._id, this.userId, 258);
    const currentUserId = this.userId;

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Applications.find({_id: appFind._id }, {fields: {sessions: 0, smtp: 0, pass: 0}}); //{fields: {_id: 1, urlid: 1, pastid: 1, products: 1, orgId: 1, datatypes: 1, open: 1, on:1, dashboards: 1, desc: 1, listed: 1, nobread: 1, market: 1, passProtect: 1, passNoCase: 1,  requireName: 1, optionalName: 1, requireEmail: 1, optionalEmail: 1, requirePhone: 1, optionalPhone: 1, addToWorkspace: 1, passHint: 1, nofoot: 1, greyhead: 1, wl: 1, color: 1, hasSmtp:1, scss: 1, css: 1, showSale: 1, showWf:1, showViz:1, lang: 1, langs: 1, i18n: 1 }}
      },
      children: [
        { find: function(app){
            check(app, Match.ObjectIncluding({_id: Match.DocumentId}));
            const fields = {_id: 1, name: 1, lang :1, icon: 1, billing: 1, wl: 1, on: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, billUsr: 1, markDel: 1};
            const ws = Workspaces.findOne({_id: app.orgId}, {fields: {_id: 1, billUsr: 1, adminUsr: 1}});
            if(ws && (ws.billUsr == currentUserId || ws.adminUsr == currentUserId)){ fields.newBilling = 1; fields.adminUsr = 1;}
            return Workspaces.find({_id: app.orgId}, {fields});
          }, //billing: 1,
          children: [
            {find: function(workspace){ check(workspace, Match.ObjectIncluding({_id: Match.DocumentId})); return Meteor.users.find({_id: workspace.billUsr}, {fields: {_id: 1, "profile.name": 1, username: 1}}); }, },
          ]},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Types.find({appId: app._id}) }, //{fields: {_id: 1, name: 1, sub: 1, linked: 1, as: 1, quotaUse: 1, desc: 1, appId: 1, orgId:1, order: 1, model: 1, modelOn: 1, opts: 1, prts: 1, override: 1, unit: 1, quotaUse: 1, link: 1}}
          children: [
            {find: function(type) { check(type, Match.ObjectIncluding({_id: Match.DocumentId})); return TransformModels.find({typeId: type._id},{limit: 1000, fields: {name: 1, typeId: 1, printable:1, pdfable:1, basicable: 1, rich: 1, name: 1}}); }},
            // {find: function(type){ check(type, Match.ObjectIncluding({_id: Match.DocumentId})); return DataManager.getCollection(type._id).find({typeId: type._id}, {fields: {displ: 1, displc: 1, typeId: 1, appId: 1, orgId: 1, mod: 1, on: 1}, limit: 5, sort: FilterTools.defaultSortFilter, }); }},
            // {find: function(type){ check(type, Match.ObjectIncluding({_id: Match.DocumentId})); return Graphs.find({typeId: type._id}, {fields: {typeId: 1, appId: 1, orgId: 1, mod: 1, on: 1, title: 1, generalOptions:1, specificOptions:1, graphType:1}, limit: 5, sort: FilterTools.defaultSortFilter, }); }}
          ]
        },
        // { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Dashboards.find({appId: app._id}, {fields: {appId: 1, name: 1, _id: 1 }, limit: 5, sort: FilterTools.defaultSortFilter }); }},
        { find: function(app) { return Workflows.find({appId: app._id}, {fields: {appId: 1, name: 1, _id: 1 }, limit: 5, sort: FilterTools.defaultSortFilter}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Landings.find({appId: app._id}, {fields: {appId: 1, orgId: 1, _id: 1, graph: 1 }}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return LandingsPublished.find({appId: app._id}, {fields: {appId: 1, orgId: 1, _id: 1, }}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Products.find({appId: app._id}, {fields: {appId: 1, orgId: 1, _id: 1, }}); }},
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("app.edit" ,function(urlid){
  SimLog.publish(this, {urlid});
  try{
    check(urlid, String);

    const appFind = Applications.findFromUrlId(urlid, {fields: {_id: 1}});
    check(appFind, Object);
    check(appFind._id, Match.DocumentId);
    SystemRoles.checkHasRight('edit', 'app', appFind._id, this.userId, 259);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Applications.find({_id: appFind._id }, {fields: {sessions: 0, pass: 0}}); //, {fields: {_id: 1, urlid: 1, pastid: 1, domains: 1, products: 1, orgId: 1, datatypes: 1, open: 1, on:1, by:1, mod:1, modby:1, dashboards: 1, desc: 1, listed: 1, nobread: 1, market: 1, passProtect: 1, passNoCase: 1, requireName: 1, optionalName: 1, requireEmail: 1, optionalEmail: 1, requirePhone: 1, optionalPhone: 1, addToWorkspace: 1, passHint: 1, nofoot: 1, greyhead: 1, wl: 1, color: 1, hasSmtp:1, scss: 1, css: 1, showSale: 1, showWf:1, showViz:1, reqUsr: 1, defRights: 1, defRoleGroup: 1, roleGroups: 1, lang: 1, langs: 1, i18n: 1  }}
      },
      children: [
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Workspaces.find({_id: app.orgId}, {fields: {_id: 1, name: 1, lang :1, icon: 1, billing: 1, wl: 1, on: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, defRights: 1, defRoleGroup: 1, roleGroups: 1, billUsr: 1, markDel: 1}}); } }, //billing: 1,
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Dashboards.find({appId: app._id}, {fields: {_id: 1, name: 1, on: 1, appId: 1, orgId: 1}}); } },
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Types.find({appId: app._id}) }, //, {fields: {_id: 1, name: 1, sub: 1, linked: 1, as: 1, quotaUse: 1, desc: 1, appId: 1, orgId:1, order: 1, displ:1, model: 1, modelOn: 1, opts: 1, prts: 1, override: 1, unit: 1, quotaUse: 1}}
          children: [
            {find: function(type, app){
              check(type, Match.ObjectIncluding({_id: Match.DocumentId}));
              check(app, Match.ObjectIncluding({_id: Match.DocumentId}));
              SimLog.findIn(SystemRoles.getRoleCodesOfType('type'));
              return Meteor.users.find({ $or: [
                {["roles."+type._id]: {$in: SystemRoles.getRoleCodesOfType('type')}},
                {_id: type.by},
              ]}, {fields: {_id: 1, username: 1, profile: 1, emails: 1, roles: 1, roleGroup: 1}});
            }}
          ]},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Invitations.find({appId: app._id}); }},
        { find: function(app) {
          check(app, Match.ObjectIncluding({_id: Match.DocumentId}));
          SimLog.findIn(SystemRoles.getRoleCodesOfType('app'), SystemRoles.getRoleCodesOfType('org'));
          const filterArray = [
            {["roles."+app._id]: {$in: SystemRoles.getRoleCodesOfType('app')}},
            {["roles."+app.orgId]: {$in: SystemRoles.getRoleCodesOfType('org')}},
          ];
          SimLog.findIn(app.reqUsr);
          if(app.reqUsr && app.reqUsr.length > 0) filterArray.push({_id: {$in: app.reqUsr}});
          return Meteor.users.find({ $or: filterArray }, {fields: {_id: 1, username: 1, profile: 1, emails: 1, roles: 1, roleGroup: 1}});
        }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Landings.find({appId: app._id}, {fields: {appId: 1, orgId: 1, i18n: 1, _id: 1, graph: 1 }}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return LandingsPublished.find({appId: app._id}, {fields: {appId: 1, orgId: 1, i18n: 1, _id: 1 }}); }},
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("workspaces.billing", function(){
  SimLog.publish(this, {});
  try{
    check(arguments, [Match.Any]);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Meteor.users.find({_id: this.userId}, {fields: {_id: 1}});
      },
      children: [
        {
          find: function(user){
            check(user, Match.ObjectIncluding({_id: Match.DocumentId}));
            return Workspaces.find({billUsr: user._id}, {fields: {_id: 1, name: 1, lang :1, on: 1, icon: 1, wl: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, appIds: 1, billing: 1, newBilling: 1, residence: 1, address: 1, VAT: 1, stripe: 1, paymentMethods: 1, billUsr: 1, defRights: 1, defRoleGroup: 1, roleGroups: 1, markDel: 1}});
          },
          children: [
            {
              find: function(ws){
                check(ws, Match.ObjectIncluding({_id: Match.DocumentId}));
                return Meteor.users.find({_id: ws.newBilling && ws.newBilling.by || null}, {fields:{profile: 1, username: 1}});
              }
            },
          ]
        },
        {
          find: function(user) {
            check(user, Match.ObjectIncluding({_id: Match.DocumentId}));
            return ProductSub.find({$or: [{userId: user._id},{billUsr: user._id}]});
          },
          children: [
            {
              find: function(subscription){
                check(subscription, Match.ObjectIncluding({_id: Match.DocumentId}));
                return Products.find({_id: subscription.prodId}, {fields: {full: 0}});
              }
            },
            {
              find: function(subscription){
                check(subscription, Match.ObjectIncluding({_id: Match.DocumentId}));
                return Applications.find({_id: subscription.appId}, {fields:{_id: 1, i18n: 1, lang: 1, icon: 1, urlid: 1 }});
              }
            },
            {
              find: function(subscription){
                check(subscription, Match.ObjectIncluding({_id: Match.DocumentId}));
                return Workspaces.find({_id: subscription.orgId}, {fields:{_id: 1, icon: 1, wl: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, appIds: 1, defRights: 1, defRoleGroup: 1, roleGroups: 1, markDel: 1}});
              }
            },
          ]
        },
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("appmodels.preview", function(count = 10){
  SimLog.publish(this, {count});
  try{
    check(arguments, [Match.Any]);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Applications.find({ model: true, modelQuota: {$exists: true}}, {
          limit: (count && count < 1000 && count > 0)? count : 10,
          skip: 0,
          sort: { modelUse: -1 },
          fields: {urlid: 1, orgId: 1, on: 1, lang: 1, langs: 1, i18n:1, icon: 1, color: 1, model: 1, modelUse: 1, modelQuota: 1, score: 1, datatypes: 1},
        });
      },
      children: [
        {
          find: function(app){
            check(app, Match.ObjectIncluding({_id: Match.DocumentId}));
            return Types.find({appId: app._id, modelQuota: {$exists: true}}, {fields:{_id: 1, appId: 1, modelQuota: 1, sub: 1, linked: 1, quotaUse: 1, i18n: 1}});
          },
        },
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publish("type.preview", function (typeIds) {
  SimLog.publish(this, {typeIds});
  check(typeIds, [Match.DocumentId]);

  try{
    SimLog.findIn(typeIds);
    return Types.find({_id: {$in: typeIds}}, {fields: {as: 1, i18n: 1, sub: 1, linked: 1}});
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
