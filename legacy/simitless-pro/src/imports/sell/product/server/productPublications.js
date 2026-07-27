import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publishComposite("product.view", function(prodId){
  SimLog.publish(this, {prodId});
  try{
    check(prodId, Match.DocumentId);
    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Products.find({_id: prodId}, {fields: {_id: 1, i18n: 1, appId: 1, orgId: 1, avail: 1, full: 1, stripe: 1, on: 1, icon: 1}});
      },
      children: [
        {
          find: function(prod){
            check(prod, Match.ObjectIncluding({_id: Match.DocumentId}));
            return Applications.find({_id: prod.appId}, {fields: { icon: 1, _id: 1, urlid: 1, products: 1, orgId: 1, datatypes: 1, open: 1, on: 1, listed: 1, lang: 1, langs: 1, i18n: 1 } });
          },
        },
        {
          find: function(prod){
            check(prod, Match.ObjectIncluding({_id: Match.DocumentId}));
            return Workspaces.find({_id: prod.orgId}, {fields: {_id: 1, name: 1, icon: 1, wl: 1}}); //TODO "billing": 1, // just quotas, not stats?
          },
          children: [
            {
              find: function(workspace){ check(workspace, Match.ObjectIncluding({_id: Match.DocumentId})); return Meteor.users.find({_id: workspace.billUsr}, {fields: {username: 1, "profile.name": 1}}); },
            },
          ],
        },
      ],
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("app.products", function(urlid){
  SimLog.publish(this, {urlid});
  try{
    check(urlid, String);

    const appFind = Applications.findFromUrlId(urlid, {fields: {_id: 1}});
    check(appFind, Object);
    check(appFind._id, Match.DocumentId);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Applications.find({_id: appFind._id }, {fields: {_id: 1, urlid: 1, icon: 1, orgId: 1, lang: 1, langs: 1, i18n: 1}}); //{fields: {_id: 1, urlid: 1, pastid: 1, domains: 1, products: 1, orgId: 1, datatypes: 1, open: 1, on:1, dashboards: 1, listed: 1, lang: 1, langs: 1, i18n: 1 }}
      },
      children: [
        {
          find: function(app){
            check(app, Match.ObjectIncluding({_id: Match.DocumentId}));
            let prodsFilter = {appId: app._id};
            if(!this.userId || !SystemRoles.hasRight("edit", "product", app._id, this.userId)){
              prodsFilter.avail = true;
            }
            return Products.find(prodsFilter);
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



Meteor.publishComposite("product.details", function(prodId){
  SimLog.publish(this, {prodId});
  try{
    check(prodId, Match.DocumentId);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Products.find({_id: prodId});
      },
      children: [
        { find: function(prod){ check(prod, Match.ObjectIncluding({_id: Match.DocumentId})); return Applications.find({_id: prod.appId}, {fields: {_id: 1, urlid: 1, icon: 1, orgId: 1, lang: 1, langs: 1, i18n: 1}})},
          children: [
            { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Dashboards.find({appId: app._id}); }, },
              { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Types.find({appId: app._id}, {fields: {override: 1, i18n: 1, defRights: 1, defRoleGroup: 1, sub: 1, prts: 1,}}); }, },
          ],
        },
        { find: function(prod){ check(prod, Match.ObjectIncluding({_id: Match.DocumentId})); return Workspaces.find({_id: prod.orgId}, {fields: {_id: 1, name: 1, lang :1, on: 1, icon: 1, billing: 1, wl: 1, seller: 1}}); }, //billing: 1,
          children: [
            { find: function(workspace){ check(workspace, Match.ObjectIncluding({_id: Match.DocumentId})); return Meteor.users.find({_id: workspace.billUsr}, {fields: {username: 1, "profile.name": 1}}); }, },
          ],
        },
      ],
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("product.subscribers", function(prodId){
  SimLog.publish(this, {prodId});
  try{
    check(prodId, Match.DocumentId);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return ProductSub.find({prodId: prodId});
      },
      children: [
        { find: function(sub){ check(sub, Match.ObjectIncluding({_id: Match.DocumentId})); return Meteor.users.find({_id: {$in: [sub.billUsr, sub.userId]}}, { fields: { _id: 1, profile: 1, username: 1 } }) } },
      ],
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
