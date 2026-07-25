import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
// import { UpdateFunctions } from '/imports/tools/methodsUpdate.js';
import { CollectionManager } from '/imports/tools/collectionManager.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.methods({
  setModel: async function(collec, objId, modelEnabled){
    SimLog.path({collec, objId, modelEnabled});
    check(collec, String);
    check(objId, String);
    check(modelEnabled, Boolean);

    SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-datamodels');

    const collection = await CollectionManager.getCollection(collec);
    collection.update({_id: objId}, {$set: {model: modelEnabled}});
  },

  setModelQuota: async function(collec, objId, quota){
    SimLog.path({collec, objId, quota});
    check(collec, String);
    check(objId, String);
    check(quota, Match.ObjectIncluding({
      numRecords: Match.OptionalOrNull(Number),
      mbFilesRec: Match.OptionalOrNull(Number),
      expUsers: Match.OptionalOrNull(Number),
      simUsers: Match.OptionalOrNull(Number),
      frequency: Match.OptionalOrNull(Number),
    }));

    SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-datamodels');

    const collection = await CollectionManager.getCollection(collec);
    collection.update({_id: objId}, {$set: {modelQuota: quota}});
  },
});
