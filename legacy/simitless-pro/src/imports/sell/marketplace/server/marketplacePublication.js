import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Products } from '/imports/database/collections/products.js';
import { LandingsPublished } from '/imports/database/collections/landings.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publishComposite("marketplace.products", function (skip, limit) {
  SimLog.publish(this, {skip, limit});
  try{
    check(skip, Match.Maybe(Match.Integer));
    check(limit, Match.Maybe(Match.Integer));
    if(!skip || skip < 0) skip = 0;
    if(!limit || limit > 1000) limit = 1000;
    return {
      find: function() {
        check(arguments, [Match.Any]);
        return Products.find({avail: true }, {skip, limit});
      },
      children: [
        {
          find: function(prod){
            check(prod, Match.ObjectIncluding({_id: Match.DocumentId}));
            return Applications.find({_id: prod.appId}, {fields: {i18n: 1, lang: 1, langs: 1, licence: 1, orgId: 1, open: 1, listed: 1, products: 1, datatypes: 1, urlid: 1}});
          }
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

Meteor.publishComposite("marketplace.landings", function (skip, limit) {
  SimLog.publish(this, {skip, limit});
  try{
    check(skip, Match.Maybe(Match.Integer));
    check(limit, Match.Maybe(Match.Integer));
    if(!skip || skip < 0) skip = 0;
    if(!limit || limit > 1000) limit = 1000;

    return {
      find: function() {
        check(arguments, [Match.Any]);
        return LandingsPublished.find({},{skip: skip, limit: limit});
      },
      children: [
        {
          find: function(landing){
            check(landing, Match.ObjectIncluding({_id: Match.DocumentId}));
            return Applications.find({_id: landing.appId}, {fields: {i18n: 1, lang: 1, langs: 1, licence: 1, orgId: 1, open: 1, listed: 1, products: 1, datatypes: 1, urlid: 1}});
          }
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

Meteor.publish("marketplace.openapps", function (skip, limit) {
  SimLog.publish(this, {skip, limit});
  check(skip, Match.Maybe(Match.Integer));
  check(limit, Match.Maybe(Match.Integer));

  try{
    if(!skip || skip < 0) skip = 0;
    if(!limit || limit > 1000) limit = 1000;
    return Applications.find({market: true},{fields: {icon: 1, urlid: 1, open: 1, icon: 1, on: 1, i18n: 1, lang: 1, langs: 1}, skip: skip, limit: limit});
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
