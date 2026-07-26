import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { Products } from '/imports/database/collections/products.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publishComposite("landing.view", function(urlid){
  SimLog.publish(this, {urlid});
  try{
    check(urlid, String);

    const appFind = Applications.findFromUrlId(urlid, {fields: {_id: 1}});
    check(appFind, Object);
    check(appFind._id, Match.DocumentId);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Applications.find({_id: appFind._id }, {fields: {_id: 1, icon: 1, urlid: 1, datatypes: 1, products: 1, listed: 1, open: 1, orgId: 1, licence: 1, lang: 1, langs: 1, i18n: 1 }});
      },
      children: [
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return LandingsPublished.find({appId: app._id}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Products.find({appId: app._id, avail: true}, {fields: {_id: 1, i18n: 1, icon: 1, appId: 1, orgId: 1, avail: 1, stripe: 1}}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Workspaces.find({_id: app.orgId}, {fields: {_id: 1, name: 1, icon: 1, wl: 1, on: 1}}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Types.find({$or: [ {_id: {$in: app.datatypes}}, {prts: {$in: app.datatypes}} ]}, {fields: {_id: 1, i18n: 1, as: 1, order: 1, appId: 1, licence: 1}}); }},
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("landing.edit", function(urlid){
  SimLog.publish(this, {urlid});
  try{
    check(urlid, String);

    const appFind = Applications.findFromUrlId(urlid, {fields: {_id: 1}});
    check(appFind, Object);
    check(appFind._id, Match.DocumentId);

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Applications.find({_id: appFind._id}, {fields: {_id: 1, i18n: 1, icon: 1, urlid: 1, datatypes: 1, products: 1, listed: 1, open: 1, orgId: 1, licence: 1, lang: 1, langs: 1, i18n: 1 }});
      },
      children: [
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Landings.find({appId: app._id}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return LandingsPublished.find({appId: app._id}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Products.find({appId: app._id, avail: true}, {fields: {_id: 1, i18n: 1, icon: 1, appId: 1, orgId: 1, avail: 1, stripe: 1}}); }},
        { find: function(app){ check(app, Match.ObjectIncluding({_id: Match.DocumentId})); return Workspaces.find({_id: app.orgId}, {fields: {_id: 1, name: 1, icon: 1, wl: 1, on: 1}}); }},
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
