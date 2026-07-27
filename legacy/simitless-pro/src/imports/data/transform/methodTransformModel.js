import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { tagsMatch } from '/imports/data/transform/tagsMatch.js';
import throwError from '/imports/tools/throwError.js';
import sanitizeHtml from '/imports/tools/sanitizeHtml.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodTransformModel.js");

Meteor.methods({
  saveTransformModel: function(transformModel){
    SimLog.path({"transformModel._id": transformModel._id, "transformModel.name": transformModel.name, transformModel});
    check(transformModel, {
      _id: Match.Maybe(Match.DocumentId),
      appId: Match.Maybe(Match.DocumentId),
      typeId: Match.Maybe(Match.DocumentId),
      printable: Match.Maybe(Boolean),
      pdfable: Match.Maybe(Boolean),
      basicable: Match.Maybe(Boolean),
      rich: Match.Maybe(Boolean),
      name: Match.Maybe(String),
      content: Match.Maybe(String),
      tags: Match.Maybe([String])
    });

    if(transformModel._id){ // if has id save existing else create one
      const dbTransformModel = TransformModels.findOne({_id: transformModel._id}, {fields: {typeId: 1}});
      SystemRoles.checkHasRight('edit', 'type', dbTransformModel.typeId, Meteor.user(), 331);
    }else{
      SystemRoles.checkHasRight('edit', 'type', transformModel.typeId, Meteor.user(), 332);
    }

    transformModel.on = (new Date()).toISOString();
    transformModel.by = Meteor.userId();
    if(transformModel.content){
      transformModel.content =
          (!s.isBlank(transformModel.content)
          && (!!~transformModel.content.indexOf('<') // has HTML content
            && !!~transformModel.content.indexOf('>')
            && sanitizeHtml((transformModel.content || "").trim())) || transformModel.content) || "";

      if(!transformModel.tags){
        transformModel.tags = transformModel.content.match(tagsMatch);
      }
    }
    if(transformModel._id){
      TransformModels.update({_id: transformModel._id}, {$set: _.omit(transformModel, '_id', 'typeId', 'appId')});
    }else{
      const modelId = TransformModels.insert(transformModel);
      // Types.update({_id: transformModel.typeId}, {$addToSet: {transform: modelId}})
      return modelId;
    }
  },
  deleteTransformModel: function(transformModelId){
    SimLog.path({transformModelId});
    check(transformModelId, Match.DocumentId);

    const transformModel = TransformModels.findOne({_id: transformModelId}, {fields: {typeId: 1}});
    if(transformModel && transformModel.typeId){
      SystemRoles.checkHasRight('edit', 'type', transformModel.typeId, Meteor.user(), 333);
      const numRemoved = TransformModels.remove({_id: transformModelId});
      if(numRemoved > 0){
        Types.update({_id: transformModel.typeId}, {$pull: {transform: transformModelId}})
        return true;
      }
    }
    return false;
  },
});
