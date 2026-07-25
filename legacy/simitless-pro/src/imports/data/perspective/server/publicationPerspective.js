import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("perspectives.item", function(searchId){
  SimLog.publish(this, {searchId});
  check(searchId, Match.DocumentId);
  try{
    try{
      check(this.userId, Match.DocumentId);
    }catch(error){
      throwError(5011);
    }

    const search = SavedPerspectives.findOne({_id: searchId},{fields: {typeId: 1}});
    if(search && search.typeId){
      SystemRoles.checkHasRight('view', 'type', search.typeId, this.userId, 446);
      return SavedPerspectives.find({_id: searchId},{fields: {name: 1, limit: 1, sort: 1, text: 1, filter: 1, columns: 1, group: 1, display: 1, appId: 1, typeId: 1, by: 1, default: 1, public: 1}});
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});

Meteor.publish("perspectives.typeId", function(typeId, limit){
  SimLog.publish(this, {typeId, limit});
  check(typeId, Match.DocumentId);
  check(limit, Match.OptionalOrNull(Number));

  try{
    try{
      check(this.userId, Match.DocumentId);
    }catch(error){
      throwError(5011);
    }

    return SavedPerspectives.find({typeId: typeId, by: this.userId},{limit: (limit && limit < 1000)? limit : 1000, fields: {name: 1, limit: 1, sort: 1, text: 1, filter: 1, columns: 1, group: 1, display: 1, appId: 1, typeId: 1, by: 1, default: 1, public: 1}});
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});

Meteor.publish("perspectives.public", function(typeId, limit){
  SimLog.publish(this, {typeId, limit});
  check(typeId, Match.DocumentId);
  check(limit, Match.OptionalOrNull(Number));

  try{
    return SavedPerspectives.find({typeId: typeId, public: true},{limit: (limit && limit < 100)? limit : 100, fields: {name: 1, limit: 1, sort: 1, text: 1, filter: 1, columns: 1, group: 1, display: 1, appId: 1, typeId: 1, by: 1, default: 1, public: 1}});
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
