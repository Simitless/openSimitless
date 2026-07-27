import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Products } from '/imports/database/collections/products.js';
import { Invitations } from '/imports/database/collections/invitations.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publishComposite("workspace.edit" ,function(urlid){
  try{
    SimLog.publish(this, {urlid});
    check(urlid, String);

    const user = Meteor.users.findOne({_id: this.userId},{filters: {roles: 1, roleGroup: 1}});
    const wsFind = Workspaces.findFromUrlId(urlid, {fields: {_id: 1, urlid:1, pastid: 1, domains: 1, reqUsr: 1}});
    check(wsFind, Object);
    check(wsFind._id, Match.DocumentId);
    SystemRoles.checkHasRight('view', 'org', wsFind._id, user, 279);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        let fields = {name: 1, _id: 1, urlid: 1, pastid: 1, referrer: 1, referrer: 1, domains: 1, profile: 1, residence: 1, address: 1, newBilling: 1, on: 1, by: 1, mod: 1, modby: 1, defRights: 1, defRoleGroup: 1, appIds: 1, reqUsr: 1, icon: 1, wl: 1, tn: 1, lang: 1, billUsr: 1, newBillUsr: 1, markDel: 1};

        if(SystemRoles.hasRight('billing', 'org', wsFind._id, user, 252)){ _.extend(fields, {billUsr: 1, billing: 1, newBillUsr: 1, newBilling: 1}); }
        if(SystemRoles.hasRight('selling', 'org', wsFind._id, user, 253)){ _.extend(fields, {seller: 1}); }

        return Workspaces.find({_id: wsFind._id }, {fields: fields});
      },
      children: [
        {
          find: function(ws){
            check(ws, Match.ObjectIncluding({_id: Match.DocumentId}));
            const groups = (SystemRoles.isInSystemRole(user, 'simitless-impersonate'))? ws.appIds : SystemRoles.getGroupsForUser(user, "app-view");
            SimLog.findIn(groups);
            return Applications.find({orgId: ws._id, $or: [{listed: true}, {_id: {$in:  groups || []} } ] }, { fields: { _id: 1, icon: 1, urlid: 1, pastid: 1, domains: 1, licence: 1, products: 1, orgId: 1, open: 1, on: 1, listed: 1, datatypes: 1, roleGroups: 1, defRights: 1, defRoleGroup: 1, reqUsr: 1, tn: 1, lang: 1, langs: 1, i18n: 1, model: 1 } });
          },
          // children: [
          //   {
          //     find: function(ws){
          //       return Products.find({orgId: ws._id, avail: true});
          //     },
          //   },
          //
          // // dashboards
          // ],
        },
        { find: function(ws){
          check(ws, Match.ObjectIncluding({_id: Match.DocumentId}));
          if(SystemRoles.hasRight('rights', 'org', ws._id, user, 254)){
            SimLog.findIn(SystemRoles.getRoleCodesOfType('org'));
            const filters = [{["roles."+ws._id]: {$in: SystemRoles.getRoleCodesOfType('org')}}];
            if(ws.reqUsr && ws.reqUsr.length >0){
              SimLog.findIn(ws.reqUsr);
              filters.push({_id: {$in: ws.reqUsr}});
            }
            return Meteor.users.find({$or: filters}, {fields: {_id: 1, username: 1, profile: 1, emails: 1, roles: 1, roleGroup: 1}});
          }
        } },
        { find: function(ws){
          check(ws, Match.ObjectIncluding({_id: Match.DocumentId}));
          if(SystemRoles.hasRight('rights', 'org', ws._id, user, 255)){
            return Invitations.find({orgId: ws._id});
          }
          //else return null; //https://github.com/englue/meteor-publish-composite/issues/18
        } },
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});

Meteor.publishComposite("workspace.view" ,function(urlid){
  try{
    SimLog.publish(this, {urlid});
    check(urlid, String);

    const user = Meteor.users.findOne({_id: this.userId},{filters: {roles: 1, roleGroup: 1}});
    const wsFind = Workspaces.findFromUrlId(urlid, {fields: {_id: 1, urlid:1, pastid: 1, domains: 1, reqUsr: 1}});
    check(wsFind, Object);
    check(wsFind._id, Match.DocumentId);
    SystemRoles.checkHasRight('view', 'org', wsFind._id, user, 278);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        let fields =  {_id: 1, name: 1, lang :1, on: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, by: 1, mod: 1, modby: 1, defRights: 1, defRoleGroup: 1, appIds: 1, icon: 1, billing: 1, wl: 1, tn: 1, lang: 1, billUsr: 1, adminUsr: 1, markDel: 1}; //billing: 1,

        if(SystemRoles.hasRight('billing', 'org', wsFind._id, user, 256)){ _.extend(fields, {billUsr: 1, newBillUsr: 1, newBilling: 1}); }
        if(SystemRoles.hasRight('selling', 'org', wsFind._id, user, 257)){ _.extend(fields, {seller: 1}); }

        return Workspaces.find({_id: wsFind._id }, {fields: fields});
      },
      children: [
        {
          find: function(ws){
            check(ws, Match.ObjectIncluding({_id: Match.DocumentId}));
            const groups = (SystemRoles.isInSystemRole(user, 'simitless-impersonate'))? ws.appIds : SystemRoles.getGroupsForUser(user, "app-view");
            SimLog.findIn(groups);
            return Applications.find({orgId: ws._id, $or: [{listed: true}, {_id: {$in:  groups || []} } ] }, { fields: { _id: 1, icon: 1, urlid: 1, pastid: 1, domains: 1, licence: 1, products: 1, orgId: 1, open: 1, on: 1, listed: 1, datatypes: 1, roleGroups: 1, tn: 1, lang: 1, langs: 1, i18n: 1, model: 1 } });
          },
          // children: [
          //   {
          //     find: function(ws){
          //       return Products.find({orgId: ws._id, avail: true});
          //     },
          //   },
          //
          // // dashboards
          // ],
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
