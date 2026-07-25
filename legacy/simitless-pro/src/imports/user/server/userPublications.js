import { Meteor } from 'meteor/meteor';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { UserStatus } from '/imports/tools/userStatus/server/';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("userConnections", function () {
  SimLog.publish(this, {});
  if (this.userId) {
    return UserStatus.connections.find({ userId: this.userId });
  }
  return [];
});


Meteor.publishComposite("user.basics", function(userId){
  SimLog.publish(this, {});
  check(arguments, [Match.Any]);

  const isAdmin = SystemRoles.isInSystemRole(this.userId, 'simitless-userprofiles');

  return {
    find: function() {
      check(arguments, [Match.Any]);
      return Meteor.users.find({_id: userId}, {fields: {_id: 1, profile: 1, username: 1, distrib: 1, status: 1, markDel: 1, undeletable: 1, mod: 1, lastReferrer: 1, allReferrers: 1}});
    },
    children: isAdmin && [
      {
        find: function(user) {
          check(user, Match.ObjectIncluding({_id: Match.DocumentId}));
          return Workspaces.find({ _id: { $in: SystemRoles.getGroupsForUser(user, "org-view") } }, { fields: { _id: 1, name: 1, lang :1, on: 1, icon: 1, billing: 1, wl: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, appIds: 1, profile: 1, billUsr: 1, adminUsr: 1, markDel: 1, roleGroups: 1} }); //billing: 1,
        },
        children: [
          {
            find: function(workspace) {
              check(workspace, Match.ObjectIncluding({_id: Match.DocumentId}));
              // if billing user, user knows itself, use this to add some more info that is only for that user instead (non-reactive choice in some case, but it should not be too much of a problem.)
              if(userId != workspace.billUsr){
                return Meteor.users.find({ _id: workspace.billUsr }, { fields: { _id: 1, "profile.name": 1} });
              }else{
                return Workspaces.find({_id: workspace._id}, {fields: {newBilling: 1}});
              }
            }
          },
        ]
      },
      {
        find: function(user) {
          check(user, Match.ObjectIncluding({_id: Match.DocumentId}));
          return Applications.find({ _id: { $in: SystemRoles.getGroupsForUser(user, "app-view") } }, { fields: { _id: 1, icon: 1, urlid: 1, open: 1, listed: 1, showSale: 1, showWf:1, nobread: 1, market: 1, passProtect: 1, passHint: 1, nofoot: 1, greyhead: 1, wl: 1, color: 1, hasSmtp:1, scss: 1, css: 1, showViz:1, suggest: 1, orgId: 1, products: 1, datatypes: 1, roleGroups: 1, dashboards: 1, on: 1, lang: 1, langs: 1, i18n: 1, model: 1, deleting: 1} });
        }
      },
      {
        find: function(user) {
          check(user, Match.ObjectIncluding({_id: Match.DocumentId}));
          return ProductSub.find({ userId: user._id, $or: [{"stripe.subscriptions.data.0.status": "active" }, {"stripe.subscriptions.data.0.status": "trialing"}, {stripe: {$exists: false}}] }, { fields: { _id: 1, appId: 1, billUsr: 1, orgId:1, priceId:1, prodId:1, userId:1, stripe:1, roleGroups: 1 } });
        },
        children: [
          {
            find: function(subscription) {
              check(subscription, Match.ObjectIncluding({_id: Match.DocumentId}));
              return Products.find({ _id: subscription.prodId }, { fields: { _id: 1, roles: 1, appId: 1, orgId: 1, avail:1, by:1, mod:1, modby: 1, icon: 1, on: 1, roleGroups: 1}});
            },
            children: [
              {
                find: function(product) {
                  check(product, Match.ObjectIncluding({_id: Match.DocumentId}));
                  return Workspaces.find({ _id: product.orgId }, { fields: { _id: 1, name: 1, lang :1, on: 1, icon: 1, billing: 1, wl: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, appIds: 1, profile: 1, billUsr: 1, adminUsr: 1, roleGroups: 1 } }); //billing: 1,
                }
              },
              {
                find: function(product) {
                  check(product, Match.ObjectIncluding({_id: Match.DocumentId}));
                  return Applications.find({ _id: product.appId }, { fields: { _id: 1, icon: 1, urlid: 1, open: 1, listed: 1, showSale: 1, showWf:1, nobread: 1, market: 1, passProtect: 1, passHint: 1, nofoot: 1, greyhead: 1, wl: 1, color: 1, hasSmtp:1, scss: 1, css: 1, showViz:1, suggest: 1, orgId: 1, products: 1, datatypes: 1, roleGroups: 1, dashboards: 1, on: 1, lang: 1, langs: 1, i18n: 1, model: 1 } });
                }
              },
            ]
          }
        ]
      },
    ] || undefined
  };
});


Meteor.publish("users.referred", function () {
  SimLog.publish(this, {});
  if (this.userId) {
    const user = Meteor.users.findOne(this.userId, {fields: {refcode: 1, distrib: 1}});
    // console.log("REF USERS", Meteor.users.find({$or: [{lastReferrer: user.refcode}, {allReferrers: user.refcode}]}, {fields: {_id: 1, profile: 1, username: 1, status: 1, markDel: 1, undeletable: 1, lastReferrer: 1, allReferrers: 1}}).fetch());
    // console.log("REF WORKSPACES", Workspaces.find({referrer: user.refcode}, {fields: {name: 1, apps: 1, billing: 1}}).fetch());
    const workspaceFields = {referrer: 1, name: 1, appIds: 1, billUsr: 1, lang: 1, on: 1, profile: 1, urlid: 1, wl: 1};
    if(user.distrib){
      workspaceFields.billing = 1;
    }
    return [
      Meteor.users.find({$or: [{lastReferrer: user.refcode}, {allReferrers: user.refcode}]}, {fields: {_id: 1, profile: 1, username: 1, emails: 1, status: 1, markDel: 1, undeletable: 1, lastReferrer: 1, allReferrers: 1}}),
      Workspaces.find({referrer: user.refcode}, {fields: workspaceFields}),
    ]
  }
  return [];
});
