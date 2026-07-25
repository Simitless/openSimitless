import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import {check, Match} from '/imports/security/extendCheck.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Quotas } from '/imports/tools/quotas/';
import { dbSchema } from '/imports/database/dbschema.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { UpdateDataFunctions } from '/imports/data/input/client/updateDataFunctions.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import throwError from '/imports/tools/throwError.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';

//console.log("LOAD methodsData.js");

Meteor.methods({
	insertNewData: async function (parentId, typeId, newData, options = {}) {
  	SimLog.path({parentId, typeId, newData: (_.isArray(newData) && newData.length) || newData});
  	check(parentId, Match.Maybe(String));
  	check(typeId, Match.DocumentId);
  	check(newData, Match.Maybe(Match.OneOf(Object,[Object])));
  	check(options, Match.Maybe(Object));

  	//TODO check newData is the correct shape
  	SystemRoles.checkHasRight('create', 'data', typeId, Meteor.user(), 348);

  	const userId = Meteor.userId();

  	// check if newData is an object or an array
  	if (newData && !_.isEmpty(newData) && !_.isArray(newData) && _.isObject(newData)) {
  		newData = [newData]; // we process arrays later, so make it so if it's just a punny object.
  	}

  	//load type details
  	const typeObject = Types.findOne({ _id: typeId },{fields: {displ: 1, displc: 1, sub:1, prts: 1, appId: 1, orgId: 1, as: 1 }});
  	check(typeObject, Object);

  	if (typeObject) {
  		SimLog.findIn(typeObject.sub);
  		const subtypes = (typeObject.sub) ? Types.find({ _id: { $in: typeObject.sub } }, {sort: {order: 1}, fields: {calc: 1, initcalc: 1, as: 1, defVal: 1, }}).fetch() : [];
  		if (!parentId && typeObject.prts && typeObject.prts.length > 0) {
  			// creating new MAIN Data, no parent ID has been provided"
  			throwError(5018);
  		}

  		const iter = (newData) ? newData.length : 1;
  		let quotaIterAdjust = 0; // this number will be adjusted negativelly in case a creation is not done. This should make the quota calculation more acurate.
  	  const idsArray = [];

  		//check quotas
  		const workspace = Workspaces.findOne({ _id: typeObject.orgId }, {fields: { "billing": 1, billUsr: 1}});
  		const currentWorkspaceQuotaUse = Quotas.wsQuotaUse(workspace._id);
  		const currentWorkspaceQuota = Quotas.dataQuotas(workspace.billing);
  			// check in 2 go as the typeTheoreticalQuotaUse is much more expansive db-call wise to calculate and most of the time people remain under quota
  		if((currentWorkspaceQuotaUse + (iter*subtypes.length)) >= currentWorkspaceQuota || (currentWorkspaceQuotaUse + (iter*Quotas.typeTheoreticalQuotaUse(typeId))) >= currentWorkspaceQuota){
  			throwError(5019);
  		}

  		//build the parent array
  		let prts = null;
  		if (parentId) {
  			const parent = DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).findOne({ _id: parentId }, {fields: {prts: 1, typeId: 1}});
  			if(parent){
  				if(parent.prts && parent.prts.length > 0){
  					prts = parent.prts.slice(0); // clone
  					prts.push(parent._id);
  				}else{
  					prts = [parent._id];
  				}
  			}else{
  				// throwError(5023);
  				console.log("Parent record not available locally to obtain heredity track of record (5023). Ignoring issue on client.", {typeId: typeObject.prts[typeObject.prts.length-1], parentId});
  			}
  		}


  		createNewRecord:for (let i = 0; i < iter; i++) {
  			const modDate = (new Date()).toISOString();

  			if(prts && prts.length > 0 && SystemFields.isSingletonObject(typeObject.as)){
  				const dataExisting = DataManager.getCollection(typeObject._id).findOne({ prts: prts[prts.length - 1]});
  				if(dataExisting && dataExisting._id){
  					console.log("Singleton object (panel) already exists while creating data record. Returning existing _id instead of creation, ", dataExisting._id);
  					quotaIterAdjust--;
  					idsArray.push(dataExisting._id);
  					continue createNewRecord; // don't create a panel that already exists, skip to next record
  				}
  			}

  			//create base object
  			const newDataObject = {
  				typeId: typeObject._id,
  				appId: typeObject.appId,
  				orgId: typeObject.orgId,
  				on: modDate,
  				by: userId,
  				mod: modDate,
  				modby: userId,
  			};
  			if(prts && prts.length > 0) newDataObject.prts = prts;

  			const newDataValues = (!!newData)? newData[i] : null;

  			for(let s = 0; s < subtypes.length; s++){
  				const subType = subtypes[s];
  				// set default value first
  				// if a value has been provided, process it (skip object for now, they have to be created at the end)
  				if(subType.as == "order"){
  					//add new order field: generate correct position
  					const countQuery = {typeId: newDataObject.typeId};
  					if(newDataObject.prts && newDataObject.prts.length > 0){ countQuery.prts = newDataObject.prts; }

  					// define the new order of things
  					const maxOrder = DataManager.getCollection(newDataObject.typeId).find(countQuery, {fields: {_id: 1}}).count()+1; // +1 as we are currently adding one
  					const inputOrder = (newDataValues && !_.isUndefined(newDataValues[subType._id]) && !_.isNull(newDataValues[subType._id]))? parseInt(newDataValues[subType._id]): null;
  					// if order is input, get it, but not more than max, if not, get default value if there is one, otherwise, get max, nothing should be less than 1 anyway
  					const newOrder = Math.max(1,((inputOrder !== null)? Math.min(maxOrder, inputOrder) : ((subType.hasOwnProperty('defVal') && subType.defVal > -1 && _.isNumber(subType.defVal))? subType.defVal : maxOrder)));

  					// if the new order is within existing records, shift every record that need shifting
  					if(newOrder < maxOrder){
  						const countUpdateQuery = {appId: newDataObject.appId, [subType._id]: { $gte: newOrder} };
  						if(newDataObject.prts && newDataObject.prts.length > 0){
  							const parentData = DataManager.getCollection(typeObject.prts[typeObject.prts.length > 0]).findOne({ _id: newDataObject.prts[newDataObject.prts.length - 1]}, {fields: {sub: 1}});
  							check(parentData, Object);
  							SimLog.findIn(parentData.sub);
  							countUpdateQuery._id = { $in: parentData.sub || []};
  						}else{
  							countUpdateQuery.prts = { $exists: false };
  						}
  						// console.log("client update #1", {thisNow: this});
  						DataManager.getCollection(newDataObject.typeId).update(countUpdateQuery, { $inc: { [subType._id]: 1 } }, { multi: true }, ()=>{});
  					}
  					newDataObject[subType._id] = newOrder;
  				}else if(subType.as == "identicode" || subType.as == "identitext"){
  					// increment performed on server only, most data is not available on the client
  					newDataObject[subType._id] = ''; //'newval'
  				}else if(subType.calc || subType.initcalc){
  					// calc on server only
  				}else if (newDataValues && !_.isUndefined(newDataValues[subType._id]) && SystemFields.canHaveAValue(subType.as) && !subType.ro){  // load the value if there is one and the type can take it
  					newDataObject[subType._id] = newDataValues[subType._id];
  				}else if (subType.hasOwnProperty('defVal')){ // otherwise, check for default
  					const typeDef = SystemFields.getFieldType(subType.as);
  					// generic initalization mechanizm
  					if(typeDef && typeDef.defValueInit){
  						// IN STUB, ASNYC WOULD PREVENT INSERTING AFTER, IGNORE SETUP VALUE, WILL BE UPDATED FROM SERVER
  						// Meteor.defer(async ()=>{
  						// 	newDataObject[subType._id] = await typeDef.defValueInit(subType.defVal);
  						// });
  					}else{
  						newDataObject[subType._id] = subType.defVal;
  					}
  				}
  			}

  			// create the Data
  			const collection = DataManager.getCollection(newDataObject.typeId);
  			let newId;

  			newId = await collection.insertAsync(newDataObject); // METEOR STUB LIMITATION, this works only if first thing before async

  			newId && idsArray.push(newId);

  			// create data panels on server only (here, it is the client stub code only)
  		}

  		// return the ids first, then finish updating
  		// Meteor.setTimeout(()=>{
  			// add these new data objects as sub-data of its parent
  			if(parentId){
  				// console.log("client update #2", {thisNow: this});
  				DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).update({ _id: parentId }, { $addToSet: {[typeObject._id]: { $each: idsArray }}}, ()=>{});
  			}

  			// update stats and quotas, on server
  			// Workspaces.update({ _id: typeObject.orgId }, { $inc: { "billing.objUsage": (iter + quotaIterAdjust)  * ((typeObject && typeObject.sub && typeObject.sub.length) || 0) } }, ()=>{});
  			// Types.update({ _id: typeObject._id }, { $inc: { quotaUse: (iter + quotaIterAdjust)  } }, ()=>{});
  		// }, 1000);

  		switch(idsArray.length){
  			case 0: return null;
  			case 1: return idsArray[0];
  			default: return idsArray;
  		}
  	}

  },
	updateData: async function(trackId, typeId, dataId, field, value){
		SimLog.path({trackId, dataId, field});
		check(trackId, String);
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, Match.DocumentId);
		check(value, Match.Any);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		if(data){
			SystemRoles.checkHasRight('edit', 'data', data, Meteor.user(), 349);

			const callerId = Meteor.userId();
			const userId = Meteor.userId();
			const fieldType = Types.findOne(field, {fields: {constFilt: 1, reqFilt: 1, as: 1}});

			if(data && (fieldType && FilterTools.validateRequired(data, fieldType) && await FilterTools.validateUniqueness(fieldType, dataId, value) && FilterTools.validateConstraints(fieldType, value) && FilterTools.validateValueConstraints(data, fieldType, value)) || (!!~dbSchema.DATA.Single.indexOf(field))){
				// console.log("UPDATE DATA", {thisNow: this, Meteor});
				return UpdateDataFunctions.updateData("UDFDF3", callerId, userId, typeId, dataId, field, value);
			}else throwError(5020, {loc: "5020-1", data, fieldType, callerId, userId, typeId, dataId, field, value});
		}else{
			console.log("udpateData has no data to update", {trackId, typeId, dataId, field, value});
		}
	},
	addData: async function(typeId, dataId, field, value, uniqueFlag){
		SimLog.path({dataId, field});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, Match.DocumentId);
		check(value, Match.Any);
		check(uniqueFlag, Boolean);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		SystemRoles.checkHasRight('edit', 'data', data, Meteor.user(), 350);

		const callerId = Meteor.userId();
		const userId = Meteor.userId();
		const fieldType = Types.findOne(field, {fields: {constFilt: 1, reqFilt: 1, as: 1}});

		if(data && (fieldType && FilterTools.validateRequired(data, fieldType) && await FilterTools.validateUniqueness(fieldType, dataId, value) && FilterTools.validateConstraints(fieldType, value) && FilterTools.validateValueConstraints(data, fieldType, value)) || (!!~dbSchema.DATA.Array.indexOf(field))){
			return UpdateDataFunctions.addData(callerId, userId, typeId, dataId, field, value, uniqueFlag);
		}else throwError(5020, {loc: "5020-2", data, fieldType, callerId, userId, typeId, dataId, field, value, uniqueFlag});
	},
	removeData: async function(typeId, dataId, field, value){
		SimLog.path({dataId, field});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, Match.DocumentId);
		check(value, Match.Any);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		SystemRoles.checkHasRight('edit', 'data', data, Meteor.user(), 351);

		const callerId = Meteor.userId();
		const userId = Meteor.userId();
		const fieldType = Types.findOne(field, {fields: {constFilt: 1, reqFilt: 1, as: 1}});

		if(data && (fieldType && FilterTools.validateRequired(data, fieldType) && await FilterTools.validateUniqueness(fieldType, dataId, value) && FilterTools.validateConstraints(fieldType, value) && FilterTools.validateValueConstraints(data, fieldType, value)) || (!!~dbSchema.DATA.Array.indexOf(field))){
			return UpdateDataFunctions.removeData(callerId, userId, typeId, dataId, field, value);
		}else throwError(5020, {loc: "5020-3", data, fieldType, callerId, userId, typeId, dataId, field, value});
	},
	deleteData: async function (typeId, dataId) { // TODO should it be deleted or marked for deletion after a grace period?
		SimLog.path({ dataId: ((_.isArray(dataId) && dataId.length) || dataId)});
		check(typeId, Match.OneOf(Match.DocumentId));
		check(dataId, Match.OneOf(Match.DocumentId, [Match.DocumentId]));

		if(_.isArray(dataId)){
			SystemRoles.checkHasRight('delete', 'data', typeId, Meteor.user(), 352);
		}else{
			SystemRoles.checkHasRight('delete', 'data', DataManager.getCollection(typeId).findOne({ _id: dataId }), Meteor.user(), 464);
		}

		const callerId = Meteor.userId();
		const userId = Meteor.userId();


		_.isArray(dataId) && SimLog.findIn(dataId); // log for debug if dataId is an array
		// console.log("DELETE DATA", dataId);
		const typeObject = Types.findOne({ _id: typeId },{fields: {_id: 1, sub:1, prts: 1, orgId: 1}});
		DataManager.getCollection(typeId).find({ _id: (_.isArray(dataId))? {$in: dataId} : dataId }).forEach((dataObject)=>{
			// console.log("DELETE DATA TYPE", typeObject, typeObject.sub);
			if (typeObject && typeObject.sub && typeObject.sub.length && typeObject.sub.length > 0) {
				SimLog.findIn(typeObject.sub);
				Types.find({ _id: {$in: typeObject.sub} }, { fields: { _id: 1, as: 1 } }).forEach((subType)=>{
					//delete all sub-objects
					// console.log("DELETE DATA SUB OBJECTS", dataObject, subType, SystemFields.isFieldType(subType.as, "object"), dataObject[subType._id], _.isArray(dataObject[subType._id]));
					if (SystemFields.isFieldType(subType.as, "object") &&  dataObject[subType._id] && _.isArray(dataObject[subType._id])) {
						for(let i = 0; i < dataObject[subType._id].length; i++){
							// console.log("DELETE DATA ONE SUB OBJECT", dataObject[subType._id][i]);
							// return Meteor.deleteData(callerId, userId, subType._id, dataObject[subType._id][i]);
							// TODO, maybe sub-objects sholud still be deleted but using a for-loop to add sub as they are discovered without having to re-call a reccursive function
						}
					}

					// update other orders if there is any order sub-type
					if(subType.as == "order"){
						const query = {[subType._id]: { $gt: dataObject[subType._id]}, prts: { $exists: false }, appId: dataObject.appId};
						if(dataObject.prts && dataObject.prts.length > 0){
							const parentData = DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).findOne({ _id: dataObject.prts[dataObject.prts.length - 1] });
							if(parentData){
								SimLog.findIn(parentData.sub);
								query._id = { $in: parentData.sub };
							}
						}

						// console.log("client update #3", {thisNow: this});
						DataManager.getCollection(typeObject._id).update(query, { $inc: { [subType._id]: -1 } }, { multi: true }, (()=>{}));
					}
				});

				const rootIds = []; // need to be defined outside of a block so that defer knows about it later

				//remove from parent
				if (dataObject.prts && dataObject.prts.length > 0 && typeObject.prts && typeObject.prts.length > 0){
					// console.log("client update #4", {thisNow: this});
					DataManager.getCollection(typeObject.prts[typeObject.prts.length - 1]).update({ _id: dataObject.prts[dataObject.prts.length - 1] }, { $pull: {[typeObject._id]: dataId} }, (()=>{}));
				}

				//finally, delete object from collection
				DataManager.getCollection(dataObject.typeId).remove(dataObject._id);


				Types.update({ _id: typeObject._id }, { $inc: { quotaUse: -1 } }, (()=>{}));
				if(typeObject.sub && typeObject.sub.length){
					Workspaces.update({ _id: typeObject.orgId }, { $inc: { "billing.objUsage": -1 * typeObject.sub.length } }, (()=>{}));
				}
			}
		});

		return true;
	},
});
