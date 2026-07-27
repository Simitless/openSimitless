import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { Applications } from '/imports/database/collections/applications.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodPerspectives.js");

Meteor.methods({
  savePerspective: function(prpctv){
    SimLog.path({"prpctv.name": prpctv.name, prpctv});
    // console.log("SEARCH", prpctv)
    check(prpctv, {
      _id: Match.Maybe(Match.DocumentId),
      name: Match.Maybe(String), // should be required for new perspective but not for update
      // skip: Match.Maybe(Match.Integer), // no skip for saving, it makes a weird experience loading the perspective !
      limit: Match.Maybe(Match.Integer),
      sort: Match.Maybe([[Match.OneOf(String, Match.Integer)]]), // and inner array should be of length 2...
      text: Match.Maybe(String),
      filter: Match.Maybe([{
        id: String,
        op: String,
        sub: Match.Maybe([String]),
        type: Match.Maybe(Match.DocumentId),
        val: Match.Maybe(Match.Any),
        // ro: Match.Maybe(Boolean), // not accepted in perspectives
      }]),
      columns: Match.Maybe([String]),
      group: Match.Maybe([Match.Maybe(String)]),
      display: Match.Maybe({overriddenDisplayType: Match.Maybe(Boolean), as: String, auto: Match.Maybe(Object)}),
      appId: Match.DocumentId,
      typeId: Match.DocumentId,
    });

    // check(prpctv, Object);
    if(prpctv._id){ // update
      const current = SavedPerspectives.findOne({_id: prpctv._id}, {fields: {by: 1}});
      if(current.by == Meteor.userId() || SystemRoles.hasRight('edit', 'type', sppv.typeId, Meteor.user(), 654)){
        SavedPerspectives.update({_id: prpctv._id}, {$set: _.omit(prpctv, '_id', 'appId', 'typeId')});
      }else throwError(5021);
    }else{ // create
      if(!prpctv.name) prpctv.name = new Date().toISOString();
      prpctv.on = (new Date()).toISOString();
      prpctv.by = Meteor.userId();
      SavedPerspectives.insert(prpctv);
    }
    return true;
  },
  sharePerspective:function(prpctvId, share){
    SimLog.path({prpctvId, share});
    check(prpctvId, Match.DocumentId);
    check(share, Boolean);
    const sppv = SavedPerspectives.findOne(prpctvId, {fields: {by: 1, typeId: 1}});
    if(sppv.by == Meteor.userId() || SystemRoles.hasRight('edit', 'type', sppv.typeId, Meteor.user(), 242)){
      SavedPerspectives.update({_id: prpctvId}, {$set: {public: share, default: false}});
    }else throwError(5021);
    return true;
  },
  defaultPerspective:function(prpctvId, defState){
    SimLog.path({prpctvId, defState});
    check(prpctvId, Match.DocumentId);
    check(defState, Boolean);
    const sppv = SavedPerspectives.findOne(prpctvId, {fields: {by: 1, typeId: 1, public: 1}});
    if(SystemRoles.hasRight('edit', 'type', sppv.typeId, Meteor.user(), 243) && sppv.public){
      SavedPerspectives.update({typeId: sppv.typeId, public: true}, {$unset: {default: null}}, {multi: true}); //reset potential previous default
      if(defState){ // set or unset new default if needed
        SavedPerspectives.update({_id: prpctvId}, {$set: {default: true}});
      }
    }else if(sppv.by == Meteor.userId()){
      SavedPerspectives.update({typeId: sppv.typeId, by: sppv.by, $or: [{public: false}, {public: {$exists: false}}]}, {$unset: {default: null, public: null}}, {multi: true}); //reset potential previous default
      if(defState){
        SavedPerspectives.update({_id: prpctvId}, {$set: {default: true}});
      }
    }else
      throwError(5021);
    return true;
  },
  deletePerspective: function(prpctvId){
    SimLog.path({prpctvId});
    check(prpctvId, Match.DocumentId);
    SystemRoles.checkLogged();
    const sppv = SavedPerspectives.findOne({_id: prpctvId});
    if(sppv.by == Meteor.userId() && !sppv.default){
      SavedPerspectives.remove({_id: prpctvId});
    }else if(sppv.by == Meteor.userId() && sppv.default){
      const replacementUser = Meteor.users.findOne({["roles."+prpctvId.appId]: "type-edit"}, {fields: {_id : 1}}) || Meteor.users.findOne({["roles."+prpctvId.appId]: "app-rights"}, {fields: {_id : 1}});
      if(replacementUser){
        SavedPerspectives.update({_id: prpctvId}, {$set: {by: replacementUser._id}});
      }else{
        SavedPerspectives.update({_id: prpctvId}, {$unset: {by: null}});
      }
    }else if(!sppv.by && SystemRoles.hasRight('edit', 'type', sppv.typeId, Meteor.user(), 244)){
      SavedPerspectives.remove({_id: prpctvId});
    }else if(sppv.by && SystemRoles.hasRight('edit', 'type', sppv.typeId, Meteor.user(), 245)){
      SavedPerspectives.update({_id: prpctvId}, {$unset: {public: null, default: null}});
    }else
      throwError(5021);

    return true;
  }
});
