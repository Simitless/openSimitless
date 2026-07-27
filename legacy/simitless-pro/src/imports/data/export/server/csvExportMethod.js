import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { DataOut } from '/imports/data/export/dataOut.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import {check, Match} from '/imports/security/extendCheck.js';
import throwError from '/imports/tools/throwError.js';

Meteor.methods({
  generateCSV: function(typeId, parentId, {text, ids, sort, filter, columns, lang}){
    SimLog.path({typeId, parentId, text, sort, filter, columns, lang});
    check(typeId, Match.DocumentId);
    check(parentId,  Match.Maybe(Match.DocumentId));
    check(text, Match.Maybe(String));
    check(ids, Match.Maybe([String]));
    check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
    check(filter, Match.Maybe([Match.Maybe(Object)]));
    check(columns, [String]);
    check(lang, Match.Maybe(String));
    SystemRoles.checkHasRight('view', 'data', typeId, this.userId, 262);
    const type = Types.findOne(typeId, {fields: {prts: 1, sub: 1, appId: 1}});
    if(type){
      const app = Applications.findOne({_id: type.appId}, {fields: {lang: 1, langs: 1}});
      if(app){
        return DataOut.csv(
          app,
          type,
          _.without(columns, "parent"),
          DataOut.fetchData(
            typeId,
            (parentId)? DataManager.getCollection(typeId).findOne({_id: parentId}, {fields: {[typeId]: 1}}): null,
            {text, ids, sort: FilterTools.ensureSort(sort), filter, columns, lang} // search structure
          ),
          {allowIncomplete: true}
        );
      }else throwError(5054, {collection: 'application', dataId: type.appId, callId: 'e5054_45'});
    }else hrowError(5054, {collection: 'type', dataId: typeId, callId: 'e5054_46'});
  }
});
