import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { renderModel } from '/imports/data/transform/server/renderModel.js';
import { tagsMatch } from '/imports/data/transform/tagsMatch.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.methods({
  getRenderedModel: async function(transformModelId, dataId){
    SimLog.path({transformModelId});
    check(transformModelId, Match.DocumentId);
    check(dataId, Match.DocumentId);
    const tm = TransformModels.findOne({_id: transformModelId});
    if(tm){
      const app = Applications.findOne({_id: tm.appId}, {fields: {lang: 1, langs: 1}}) || Applications.findOne({_id: Types.findOne({_id: tm.typeId}, {fields: {appId: 1}}).appId}, {fields: {lang: 1, langs: 1}}); // fallback to searching through type records as initially appId was not recorded
      if(app){
        return await renderModel(app, tm, dataId);
      }else throwError(5054, {collection: 'application', dataId: tm.appId, callId: 'e5054_47'});
    }else throwError(5054, {collection: 'transform model', dataId: transformModelId, callId: 'e5054_48'});
  },
});
