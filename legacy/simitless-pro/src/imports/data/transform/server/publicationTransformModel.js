import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("transformModels-full", function(typeId){
  SimLog.publish(this, {typeId});
  check(typeId, Match.DocumentId);

  try{
    SystemRoles.checkHasRight('view', 'type', typeId, this.userId, 275);
    return TransformModels.find({typeId: typeId},{limit: 1000});
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});

Meteor.publish("transformModels-names", function(typeId){
  SimLog.publish(this, {typeId});
  check(typeId, Match.DocumentId);

  try{
    SystemRoles.checkHasRight('view', 'type', typeId, this.userId, 276);
    return TransformModels.find({typeId: typeId},{limit: 1000, fields: {name: 1, typeId: 1, printable:1, pdfable:1, basicable: 1, rich: 1}});
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
