import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { dbSchema } from '/imports/database/dbschema.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsUpdate.js");

export const UpdateFunctions = { // import { UpdateFunctions } from '/imports/tools/methodsUpdate.js'; //const { UpdateFunctions } = await import('/imports/tools/methodsUpdate.js');
	updateSetting: async function (callerId, userId, collection, objectId, fieldCodes, values) {
		SimLog.path({callerId, userId, collection, objectId, fieldCodes, values});
		check(collection, String);
		check(objectId, String);
		check(fieldCodes, Match.OneOf(String, [String]));
		check(values, Match.OneOf(Match.Any, [Match.Any]));

		if (Meteor.isDevelopment && values == "[object Object]") console.warn("WARN updateSetting, value is object...", JSON.stringify(values));

		if (collection != "type" && collection != "workspace"
        && collection != "user" && collection != "product" && collection != "application"
        && collection != "dashboard" && collection != "graph" && collection != "graphseries"
				&& collection != "landing" && collection != "workflow" && collection != "workflowstep")
			throwError(5050, {collection: collection, callId: 'e5050_27'});
		if (!objectId)
			throwError(5051, {collection: collection, callId: 'e5051_28'});
		if (!fieldCodes)
			throwError(5052, {collection: collection, callId: 'e5052_29'});

		const isValuesArray = TypeCheck.isArray(fieldCodes);

		const fieldCodesArray = (isValuesArray) ? fieldCodes : [fieldCodes];
		const valuesArray = (isValuesArray) ? values : [values];

		if (fieldCodesArray.length != valuesArray.length)
			throwError(5053, {collection: collection, fieldCode: fieldCode, values:values, callId: 'e5053_30'});

		for (let f = 0; f < fieldCodesArray.length; f++) {
			const fieldCode = fieldCodesArray[f];

			const splittedField = fieldCode.split(".");
			const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

			if(collection == "type" && !(~dbSchema.TYPE.Single.indexOf(fieldCode) || ~dbSchema.TYPE.Single.indexOf(i18nFieldCode))
	      || collection == "application" && !(~dbSchema.APPLICATION.Single.indexOf(fieldCode) || ~dbSchema.APPLICATION.Single.indexOf(i18nFieldCode))
	      || collection == "dashboard" && !(~dbSchema.DASHBOARD.Single.indexOf(fieldCode) || ~dbSchema.DASHBOARD.Single.indexOf(i18nFieldCode))
	      || collection == "product" && !(~dbSchema.PRODUCT.Single.indexOf(fieldCode) || ~dbSchema.PRODUCT.Single.indexOf(i18nFieldCode))
	      || collection == "landing" && !(~dbSchema.LANDING.Single.indexOf(fieldCode) || ~dbSchema.LANDING.Single.indexOf(i18nFieldCode))
	      || collection == "graph" && !(~dbSchema.GRAPH.Single.indexOf(fieldCode) || ~dbSchema.GRAPH.Single.indexOf(i18nFieldCode))
				|| collection == "graphseries" && !(~dbSchema.GRAPHSERIES.Single.indexOf(fieldCode) || ~dbSchema.GRAPHSERIES.Single.indexOf(i18nFieldCode))
				|| collection == "workflow" && !(~dbSchema.WORKFLOW.Single.indexOf(fieldCode) || ~dbSchema.WORKFLOW.Single.indexOf(i18nFieldCode))
				|| collection == "workflowstep" && !(~dbSchema.WORKFLOWSTEP.Single.indexOf(fieldCode) || ~dbSchema.WORKFLOWSTEP.Single.indexOf(i18nFieldCode))
        || collection == "workspace" && !(~dbSchema.WORKSPACE.Single.indexOf(fieldCode) || ~dbSchema.WORKSPACE.Single.indexOf(i18nFieldCode))
                                       && !(dbSchema.WORKSPACE.HasStub(fieldCode) || dbSchema.WORKSPACE.HasStub(i18nFieldCode))
        || collection == "user" && !(~dbSchema.USER.Single.indexOf(fieldCode) || ~dbSchema.USER.Single.indexOf(i18nFieldCode))) {
					// security, has the fieldCode been tempered with?
				throwError(5055, {collection: collection, fieldCode: fieldCode, callId: 'e5055_31'});
			}
		}

		const { CollectionManager } = await import('/imports/tools/collectionManager.js');
		const collec = await CollectionManager.getCollection(collection);

		const currentObject = collec.findOne({ _id: objectId });

		if (!currentObject)
			throwError(5057, {collection: collection, objectId: objectId, callId: 'e5057_32'});

		const appId = (collection != "workspace" && collection != "user" && (currentObject.appId || currentObject._id)) || undefined;

		const now = (new Date()).toISOString();
		const set = (Meteor.isServer)? {mod: now, modby: userId} : {};

		for (let f = 0; f < fieldCodesArray.length; f++) {
			const fieldCode = fieldCodesArray[f];
			const value = valuesArray[f];

			//ensure any number is recorded as a number
			if (TypeCheck.isNumber(value)) { // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side and underscore checks inner type, not actual content.
				set[fieldCode] = parseFloat(value);
			} else {
				set[fieldCode] = value;
			}
		}

		if(collection == "landing"){
			set["changed"] = true;
		}

		if(Meteor.isServer){
			const history = {until: now, by: userId, objectId: objectId};
			if(appId) history.appId = appId;
			else if (collection == "workspace") history.wsId = objectId;
			else if (collection == "user") history.userId = objectId;
			for (let f = 0; f < fieldCodesArray.length; f++) {
				const fieldCode = fieldCodesArray[f];
				const previousValue = DottedFields.get(currentObject, fieldCode);
				DottedFields.set(history, fieldCode, previousValue);
			}
			const { CollectionManager } = await import('/imports/tools/collectionManager.js');
			const collecHistory = await CollectionManager.getHistoryCollection(collection);
			collecHistory.insert(history);
		}
		collec.update({_id: objectId}, {$set : set}, Meteor.isClient && (()=>{}) || undefined);

		if(Meteor.isServer){
			Meteor.defer(async () => {
				if(collection == "type"){
					if(!!~fieldCodesArray.indexOf('displ') || !!~fieldCodesArray.indexOf('displc') || !!~fieldCodesArray.indexOf('colors')){
						const { DisplayValueTools } = await import('/imports/data/input/server/updateDisplayValue.js');
						const { DataManager }  = await import('/imports/tools/dataManager/dataManager.js');
						for (let f = 0; f < fieldCodesArray.length; f++) {
							const fieldCode = fieldCodesArray[f];
							// console.log("changing display fields", fieldCodesArray)
							if(fieldCode == "displ" || fieldCode == "displc"){
								// objectId is typeId
								DataManager.getCollection(objectId).find({typeId: objectId},{fields: {_id: 1}}).forEach((data) =>{
									if(fieldCode == "displ") DisplayValueTools.updateDisplayValue(data._id, objectId);
									if(fieldCode == "displc") DisplayValueTools.updateDisplayColor(data._id, objectId);
								});
							}else if(fieldCode == "colors"){
								// currentObject is Type
								const parentTypeId = currentObject.prts[currentObject.prts.length-1];
								DataManager.getCollection(parentTypeId).find({typeId: parentTypeId},{fields: {_id: 1}}).forEach((data) =>{
									DisplayValueTools.updateDisplayColor(data._id, objectId);
								});
							}
						}
					}
				}else if(collection =="user"){
					if(!!~fieldCodesArray.indexOf('profile.name')){
						import('/imports/data/input/server/updateDisplayValue.js').then(({ DisplayValueTools })=>{
							import('/imports/tools/systemfields.js').then(async ({ SystemFields })=>{
								// update linked data that are displaying this user name
								const user = Meteor.users.findOne(objectId, {fields: {_id: 1, roles: 1, roleGroup: 1}});
								const keys = _.union(_.keys(user.roles), _.keys(user.roleGroup));

								const userDataTypes = SystemFields.userDataTypes;
								if(keys && keys.length > 0 && userDataTypes && userDataTypes.length > 0){
									const { Types } = await import('/imports/database/collections/types.js');
									Types.find({appId: {$in: keys}, as: {$in: userDataTypes}}, {fields: {_id: 1, prts: 1}}).forEach((type)=>{
										const parentId = type.prts && type.prts.length > 0 && type.prts[type.prts.length -1];
										if(parentId){
											const parent = Types.findOne(parentId, {fields: {_id: 1, displ: 1}});
											if(parent.displ && !!~parent.displ.indexOf(type._id)){
												Meteor.defer(async () => {
													const { DataManager }  = await import('/imports/tools/dataManager/dataManager.js');
													DataManager.getCollection(parent._id).find({typeId: parent._id, [type._id]: user._id},{fields: {_id: 1}}).forEach((data) =>{
														DisplayValueTools.updateDisplayValue(data._id, parent._id);
													});
												});
											}
										}
									});
								}
							});
						});
					}
				}
			});
		}
	},
	updateOrder: async function (callerId, userId, collection, objectId, newPosition){
		SimLog.path({callerId, userId, collection, objectId, newPosition});
		check(collection, Match.OneOf("type"));
		check(objectId, String);
		check(newPosition, Match.Integer);

		if(collection == "type"){
			const { CollectionManager } = await import('/imports/tools/collectionManager.js');
			const collec = await CollectionManager.getCollection(collection);
			const currentType = collec.findOne({ _id: objectId }, {fields: {order: 1, appId: 1, prts: 1}});
			if(currentType){
				if(newPosition != currentType.order){
					const query = {appId: currentType.appId};
					if(currentType.prts && currentType.prts.length > 0){
						const parentType = collec.findOne({ _id: currentType.prts[currentType.prts.length - 1] }, {fields: {sub: 1}});
						check(parentType, Object);
						SimLog.findIn(parentType.sub);
						query._id = { $in: parentType.sub || [] };
					}else{
						query.prts = { $exists: false };
					}

					if(Meteor.isServer ){ //|| query._id "$in[]" made it true // client can only update documents by _id. Avoid error from client if updating all records
						if(newPosition > currentType.order){
							query.order = { $gt: currentType.order, $lte: newPosition };
							collec.update(query, { $inc: { order: -1 } }, { multi: true }, Meteor.isClient && (()=>{}) || undefined);
						}else{
							query.order = { $gte: newPosition, $lt: currentType.order };
							collec.update(query, { $inc: { order: 1 } }, { multi: true }, Meteor.isClient && (()=>{}) || undefined);
						}
					}

					return await UpdateFunctions.updateSetting(callerId, userId, collection, objectId, "order", newPosition);
				}
			}else{
				throwError(5054, {collection: "type", objectId: objectId, callId: 'e5054_33'});
			}
		}else{
			throwError(5056, {collection: collection, callId: 'e5056_34'});
		}
	},
	addSetting: async function (callerId, userId, collection, objectId, fieldCode, value, uniqueValueFlag) {
		SimLog.path({callerId, userId, collection, objectId, fieldCode, value, uniqueValueFlag});
		check(collection, String);
		check(objectId, String);
		check(fieldCode, String);
		check(value, Match.Any);
		check(uniqueValueFlag, Match.Maybe(Boolean));

		if (collection != "type" && collection != "workspace"
				&& collection != "user" && collection != "product" && collection != "application"
				&& collection != "dashboard" && collection != "graph" && collection != "graphseries"
				&& collection != "landing" && collection != "workflow" && collection != "workflowstep")
			throwError(5050, {collection: collection, callId: 'e5050_35'});
		if (!objectId) { throwError(5051, {collection: collection, callId: 'e5051_36'}); }
		if (!fieldCode) { throwError(5052, {collection: collection, callId: 'e5052_37'}); }

		const splittedField = fieldCode.split(".");
		const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

		if (collection == "type" && !(~dbSchema.TYPE.Array.indexOf(fieldCode) || ~dbSchema.TYPE.Array.indexOf(i18nFieldCode))
			|| collection == "application" && !(~dbSchema.APPLICATION.Array.indexOf(fieldCode) || ~dbSchema.APPLICATION.Array.indexOf(i18nFieldCode))
			|| collection == "dashboard" && !(~dbSchema.DASHBOARD.Array.indexOf(fieldCode) || ~dbSchema.DASHBOARD.Array.indexOf(i18nFieldCode))
			|| collection == "product" && !(~dbSchema.PRODUCT.Array.indexOf(fieldCode) || ~dbSchema.PRODUCT.Array.indexOf(i18nFieldCode))
			|| collection == "landing" && !(~dbSchema.LANDING.Array.indexOf(fieldCode) || ~dbSchema.LANDING.Array.indexOf(i18nFieldCode))
			|| collection == "graph" && !(~dbSchema.GRAPH.Array.indexOf(fieldCode) || ~dbSchema.GRAPH.Array.indexOf(i18nFieldCode))
			|| collection == "graphseries" && !(~dbSchema.GRAPHSERIES.Array.indexOf(fieldCode) || ~dbSchema.GRAPHSERIES.Array.indexOf(i18nFieldCode))
			|| collection == "workflow" && !(~dbSchema.WORKFLOW.Array.indexOf(fieldCode) || ~dbSchema.WORKFLOW.Array.indexOf(i18nFieldCode))
			|| collection == "workflowstep" && !(~dbSchema.WORKFLOWSTEP.Array.indexOf(fieldCode) || ~dbSchema.WORKFLOWSTEP.Array.indexOf(i18nFieldCode))
			|| collection == "workspace" && !(~dbSchema.WORKSPACE.Array.indexOf(fieldCode) || ~dbSchema.WORKSPACE.Array.indexOf(i18nFieldCode))
			|| collection == "user" && !(~dbSchema.USER.Array.indexOf(fieldCode) || ~dbSchema.USER.Array.indexOf(i18nFieldCode))) { // security, has the fieldCode been tempered with?
			throwError(5055, {collection: collection, fieldCode: fieldCode, callId: 'e5055_38'});
		}

		const { CollectionManager } = await import('/imports/tools/collectionManager.js');
		const collec = await CollectionManager.getCollection(collection);

		const currentObject = collec.findOne({ _id: objectId });

		if (!currentObject)
			throwError(5057, {collection: collection, objectId: objectId, callId: 'e5057_39'});

		const appId = (collection != "workspace" && collection != "user" && (currentObject.appId || currentObject._id)) || undefined;

		const now = (new Date()).toISOString();
		const set =  (Meteor.isServer)? { mod: now, modby: userId }: {}
		const push = {};

		//ensure any number is recorded as a number
		if (TypeCheck.isNumber(value)) { // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side and underscore checks inner type, not actual content.
			push[fieldCode] = parseFloat(value);
		} else {
			push[fieldCode] = value;
		}

		if (collection == "landing") { set["changed"] = true; }


		const updateSettings = {$set: set};
		if(_.isArray(push[fieldCode])){
			if(!currentObject[fieldCode]){ // field does not exists, need to set the value in an array
				updateSettings.$set[fieldCode] = push[fieldCode];
			}else if(uniqueValueFlag === true){ // field exists and is should have unique value
				updateSettings.$addToSet = {$each: push};
			} else {   // field exists and unique value does not matter
				updateSettings.$push = {$each: push};
			}
		}else{
			if(!currentObject[fieldCode]){ // field does not exists, need to set the value in an array
				updateSettings.$set[fieldCode] = [push[fieldCode]];
			}else if(uniqueValueFlag === true){ // field exists and is should have unique value
				updateSettings.$addToSet = push;
			} else {   // field exists and unique value does not matter
				updateSettings.$push = push;
			}
		}

		if(Meteor.isServer){
			const history = {on: now, action: "add", by: userId, objectId: objectId };
			if(appId) history.appId = appId;
			else if (collection == "workspace") history.wsId = objectId;
			else if (collection == "user") history.userId = objectId;
			DottedFields.set(history, fieldCode, DottedFields.get(currentObject, fieldCode));
			const { CollectionManager } = await import('/imports/tools/collectionManager.js');
			const collecHistory = await CollectionManager.getHistoryCollection(collection);
			collecHistory.insert(history);
		}

		collec.update({ _id: objectId }, updateSettings, Meteor.isClient && (()=>{}) || undefined);

		if(Meteor.isServer){
			if(collection == "type" && (fieldCode == "displ" || fieldCode == "displc")){ //
				Meteor.defer(async () => {
					const { DisplayValueTools } = await import('/imports/data/input/server/updateDisplayValue.js');
					const { DataManager }  = await import('/imports/tools/dataManager/dataManager.js');
					// objectId is typeId
					DataManager.getCollection(objectId).find({typeId: objectId},{fields: {_id: 1}}).forEach((data) =>{
						if(fieldCode == "displ") DisplayValueTools.updateDisplayValue(data._id, objectId);
						if(fieldCode == "displc") DisplayValueTools.updateDisplayColor(data._id, objectId);
					});
				});
			}
		}
	},
	removeSetting: async function (callerId, userId, collection, objectId, fieldCode, value) {
		SimLog.path({callerId, userId, collection, objectId, fieldCode, value});
		check(collection, String);
		check(objectId, String);
		check(fieldCode, String);
		check(value, Match.Any);

		if (collection != "type" && collection != "workspace"
				&& collection != "user" && collection != "product" && collection != "application"
				&& collection != "dashboard" && collection != "graph" && collection != "graphseries"
				&& collection != "landing" && collection != "workflow" && collection != "workflowstep")
			throwError(5050, {collection: collection, callId: 'e5050_40'});
		if (!objectId) { throwError(5051, {collection: collection, callId: 'e5051_41'}); }
		if (!fieldCode) { throwError(5052, {collection: collection, callId: 'e5052_42'}); }

		const splittedField = fieldCode.split(".");
		const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

		if (collection == "type" && !(~dbSchema.TYPE.Array.indexOf(fieldCode) || ~dbSchema.TYPE.Array.indexOf(i18nFieldCode))
			|| collection == "application" && !(~dbSchema.APPLICATION.Array.indexOf(fieldCode) || ~dbSchema.APPLICATION.Array.indexOf(i18nFieldCode))
			|| collection == "dashboard" && !(~dbSchema.DASHBOARD.Array.indexOf(fieldCode) || ~dbSchema.DASHBOARD.Array.indexOf(i18nFieldCode))
			|| collection == "product" && !(~dbSchema.PRODUCT.Array.indexOf(fieldCode) || ~dbSchema.PRODUCT.Array.indexOf(i18nFieldCode))
			|| collection == "landing" && !(~dbSchema.LANDING.Array.indexOf(fieldCode) || ~dbSchema.LANDING.Array.indexOf(i18nFieldCode))
			|| collection == "graph" && !(~dbSchema.GRAPH.Array.indexOf(fieldCode) || ~dbSchema.GRAPH.Array.indexOf(i18nFieldCode))
			|| collection == "graphseries" && !(~dbSchema.GRAPHSERIES.Array.indexOf(fieldCode) || ~dbSchema.GRAPHSERIES.Array.indexOf(i18nFieldCode))
			|| collection == "workflow" && !(~dbSchema.WORKFLOW.Array.indexOf(fieldCode) || ~dbSchema.WORKFLOW.Array.indexOf(i18nFieldCode))
			|| collection == "workflowstep" && !(~dbSchema.WORKFLOWSTEP.Array.indexOf(fieldCode) || ~dbSchema.WORKFLOWSTEP.Array.indexOf(i18nFieldCode))
			|| collection == "workspace" && !(~dbSchema.WORKSPACE.Array.indexOf(fieldCode) || ~dbSchema.WORKSPACE.Array.indexOf(i18nFieldCode))
			|| collection == "user" && !(~dbSchema.USER.Array.indexOf(fieldCode) || ~dbSchema.USER.Array.indexOf(i18nFieldCode))) { // security, has the fieldCode been tempered with?
			throwError(5055, {collection: collection, fieldCode: fieldCode, callId: 'e5055_43'});	}

		const { CollectionManager } = await import('/imports/tools/collectionManager.js');
		const collec = await CollectionManager.getCollection(collection);

		const currentObject = collec.findOne({ _id: objectId });

		if (!currentObject)
			throwError(5057, {collection: collection, objectId: objectId, callId: 'e5057_44'});

		const appId = (collection != "workspace" && collection != "user" && (currentObject.appId || currentObject._id)) || undefined;

		const now = (new Date()).toISOString();
		const set =  (Meteor.isServer)? { mod: now, modby: userId }: {};
		const pull = {};

		//ensure any number is recorded as a number
		if (TypeCheck.isNumber(value)) { // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side and underscore checks inner type, not actual content.
			pull[fieldCode] = parseFloat(value);
		} else {
			pull[fieldCode] = value;
		}

		if (collection == "landing") { set["changed"] = true; }

		if(Meteor.isServer){
			const history = { on: now, action: "del", by: userId, objectId: objectId };
			if(appId) history.appId = appId;
			else if (collection == "workspace") history.wsId = objectId;
			else if (collection == "user") history.userId = objectId;
			DottedFields.set(history, fieldCode, DottedFields.get(currentObject, fieldCode));

			const { CollectionManager } = await import('/imports/tools/collectionManager.js');
			const collecHistory = await CollectionManager.getHistoryCollection(collection);

			collecHistory.insert(history);
		}

		collec.update({ _id: objectId }, { $set: set, $pull: pull }, Meteor.isClient && (()=>{}) || undefined);

		if(Meteor.isServer){
			if(collection == "type" && (fieldCode == "displ" || fieldCode == "displc")){
				Meteor.defer(async () => {
					const { DisplayValueTools } = await import('/imports/data/input/server/updateDisplayValue.js');
					const { DataManager }  = await import('/imports/tools/dataManager/dataManager.js');
					// objectId is typeId
					DataManager.getCollection(objectId).find({typeId: objectId},{fields: {_id: 1}}).forEach((data) =>{
						if(fieldCode == "displ") DisplayValueTools.updateDisplayValue(data._id, objectId);
						if(fieldCode == "displc") DisplayValueTools.updateDisplayColor(data._id, objectId);
					});
				});
			}
		}
		// }
	},
}



Meteor.methods({
	updateSetting: async function (collection, objectId, fieldCodes, values) {
		// console.log("updateSetting-DEBUG", collection, objectId, fieldCodes, values);
		SimLog.path({collection, objectId});
		check(collection, String);
		check(objectId, String);
		check(fieldCodes, Match.OneOf(String, [String]));
		check(values, Match.OneOf(Match.Any, [Match.Any]));
		const { SystemRoles } = await import('/imports/security/systemRoles.js');
		SystemRoles.checkLogged();

		const { CollectionManager } = await import('/imports/tools/collectionManager.js');
		await CollectionManager.checkEditRights(Meteor.userId(), collection, objectId);
    return await UpdateFunctions.updateSetting(Meteor.userId(), Meteor.userId(), collection, objectId, fieldCodes, values);
  },
	updateOrder: async function (collection, objectId, newPosition) {
		SimLog.path({collection, objectId, newPosition});
		check(objectId, String);
		check(collection, String);
		check(collection, Match.OneOf("type", "section"));
		check(newPosition, Match.Integer);
		const { SystemRoles } = await import('/imports/security/systemRoles.js');
		SystemRoles.checkLogged();

		const { CollectionManager } = await import('/imports/tools/collectionManager.js');
		await CollectionManager.checkEditRights(Meteor.userId(), collection, objectId);
		return await UpdateFunctions.updateOrder(Meteor.userId(), Meteor.userId(), collection, objectId, newPosition);
	},
	addSettingServerOnly: async function(collection, objectId, fieldCode, value, uniqueValueFlag){
		if(Meteor.isServer){
			SimLog.path({collection, objectId, fieldCode, value, uniqueValueFlag});
			check(collection, String);
			check(objectId, String);
			check(fieldCode, String);
			check(value, Match.Any);
			const { SystemRoles } = await import('/imports/security/systemRoles.js');
			SystemRoles.checkLogged();

			const { CollectionManager } = await import('/imports/tools/collectionManager.js');
			await CollectionManager.checkEditRights(Meteor.userId(), collection, objectId);
			return await UpdateFunctions.addSetting(Meteor.userId(), Meteor.userId(), collection, objectId, fieldCode, value, uniqueValueFlag);
		}
	},
	addSetting: async function (collection, objectId, fieldCode, value, uniqueValueFlag) {
		SimLog.path({collection, objectId, fieldCode, value, uniqueValueFlag});
		check(collection, String);
		check(objectId, String);
		check(fieldCode, String);
		check(value, Match.Any);
		const { SystemRoles } = await import('/imports/security/systemRoles.js');
		SystemRoles.checkLogged();

		const { CollectionManager } = await import('/imports/tools/collectionManager.js');
		await CollectionManager.checkEditRights(Meteor.userId(), collection, objectId);
		return await UpdateFunctions.addSetting(Meteor.userId(), Meteor.userId(), collection, objectId, fieldCode, value, uniqueValueFlag);
	},
	removeSetting: async function (collection, objectId, fieldCode, value) {
		SimLog.path({collection, objectId, fieldCode, value});
		check(collection, String);
		check(objectId, String);
		check(fieldCode, String);
		check(value, Match.Any);
		const { SystemRoles } = await import('/imports/security/systemRoles.js');
		SystemRoles.checkLogged();

		const { CollectionManager } = await import('/imports/tools/collectionManager.js');
		await CollectionManager.checkEditRights(Meteor.userId(), collection, objectId);
		return await UpdateFunctions.removeSetting(Meteor.userId(), Meteor.userId(), collection, objectId, fieldCode, value);
  },
});
