import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Types } from '/imports/database/collections/types.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { DisplayValueTools } from '/imports/data/input/server/updateDisplayValue.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { tagsMatch } from '/imports/data/transform/tagsMatch.js';
import { genBarcodeImage } from '/imports/tools/barcode/genBarcodeImage.js';
import {check, Match} from '/imports/security/extendCheck.js';

function cleanUndefinedValue(value){
  return !s.isBlank(value) && value || '';
}

export async function renderModel(app, transformModel, dataId){
  if(transformModel && transformModel.typeId){
    SystemRoles.checkHasRight('view', 'type', transformModel.typeId, Meteor.user(), 329);
    const data = DataManager.getCollection(transformModel.typeId).findOne({_id: dataId});
    const type = Types.findOne({_id: transformModel.typeId});
    if(type && data){
      SystemRoles.checkHasRight('view', 'data', data, Meteor.user(), 330);
      const mapObject = {};
      if(transformModel.tags && transformModel.tags.length > 0){
        for(const tag of transformModel.tags){
          const [modelTagType, objectId, ...args] = tag.replace(/{#|#}/g, '').split(':'); // find equivalent
          if(modelTagType == 'transform'){
            const subtransformmodel = TransformModels.findOne({_id: objectId});
            const dataValueOfSubtypeFromModel = data[subtransformmodel.typeId];
            if(dataValueOfSubtypeFromModel){
              if(_.isArray(dataValueOfSubtypeFromModel)){
                mapObject[tag] = '';
                const transformModel = TransformModels.findOne({_id: objectId});
                for(var i = 0; i < dataValueOfSubtypeFromModel.length; i++){
                  const val = dataValueOfSubtypeFromModel[i];
                  if(typeof val == 'string' && val.length == 17){ // 17 is length of ID
                    mapObject[tag] += await renderModel(app, transformModel, val);
                  }
                }
              }else{
                if(typeof dataValueOfSubtypeFromModel == 'string' && dataValueOfSubtypeFromModel.length == 17){
                  const transformModel = TransformModels.findOne({_id: objectId});
                  mapObject[tag] = await renderModel(app, objectId, dataValueOfSubtypeFromModel);
                }
              }
            }
          }else if(modelTagType == 'type'){
            const fieldType = Types.findOne({_id: objectId});
            if(fieldType){
              if((fieldType.as == 'identicode' || fieldType.as == 'identitext') && !(fieldType.opts && fieldType.opts.nobar)){
                // TODO if no barcode option, do not transform barcode but just value?
                mapObject[tag] = await genBarcodeImage(tag.replace(/{#|#}/g,''), data[fieldType._id]);
              }else if(fieldType.as == 'color'){
                if(data[fieldType._id]){
                  mapObject[tag] = `<span style="width: 15px; height: 15px; background-color:${data[fieldType._id]};"></span>`;
                }else{
                  mapObject[tag] = '';
                }
              }else if(fieldType.as == 'image' || fieldType.as == 'file'){
                if(data[fieldType._id]){
                  const file = data[fieldType._id];
                  if(s.startsWith(file.type,"image/")){
                    mapObject[tag] = `<img src="${FileTools.getSignedUrl(file.key)}" style="max-width: 100%;"/>`;
                  }else if(FileTools.isFileOfType(file.key,"pdf")){
                    mapObject[tag] = `<iframe src="${FileTools.getSignedUrl(file.key)}" frameborder="0" style="width: 100%; height: 800px;"></iframe>`;
                  }else{
                    mapObject[tag] = file.key;
                  }
                }else{
                  mapObject[tag] = '';
                }
              }else{
                mapObject[tag] = DisplayValueTools.getDisplayValueOfField(app, data, fieldType);
              }
            }
          }else if(modelTagType == 'qr'){
            // TODO change value to QR base64 png mapObject[tag] = DisplayValueTools.getDisplayValueOfField(app, data, fieldType);
          }else if(modelTagType == 'barcode'){
            mapObject[tag] = await genBarcodeImage(tag.replace(/{#|#}/g,''), data._id);
          }
        }
        return transformModel.content.replace(tagsMatch, function(matched){
          return cleanUndefinedValue(mapObject[matched]);
        });
      }else return transformModel.content;
    }
  }
}
