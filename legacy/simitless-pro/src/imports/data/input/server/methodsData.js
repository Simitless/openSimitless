import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Quotas } from '/imports/tools/quotas/';
import { dbSchema } from '/imports/database/dbschema.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { RegexpValidate } from '/imports/tools/regexpValidate.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { InternalNotifications } from '/imports/notifications/server/internalNotify.js';
import { calculationValueChangedRootIdIfNecessary, calculationValueChangedRootId, recalculateData } from '/imports/data/calculation/server/calculationProcess.js';
import { DisplayValueTools } from '/imports/data/input/server/updateDisplayValue.js';
import { FileToolsServer } from '/imports/tools/uploadZone/server/fileTools.js';
import { LogError } from '/imports/admin/server/methodsErrorLog.js';
import { alphaIncrement } from '/imports/tools/alphaIncrement.js';
import delay from '/imports/tools/delay.js';
import sanitizeHtml from '/imports/tools/sanitizeHtml.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

export const DataFunctions = {
	insertNewData: async function (callerId, userId, parentId, typeId, newData, options = {}) {
		SimLog.path({callerId, userId, parentId, typeId, newData: ((_.isArray(newData) && newData.length) || newData)});
		check(parentId, Match.Maybe(String));
		check(typeId, Match.DocumentId);
		check(newData, Match.Maybe(Match.OneOf(Object,[Object])));
		check(options, Match.Maybe(Object));

		// check if newData is an object or an array
		if (newData && !_.isEmpty(newData) && !_.isArray(newData) && _.isObject(newData)) {
			newData = [newData]; // we process arrays later, so make it so if it's just a punny object.
		}

		//load type details
		const typeObject = Types.findOne({ _id: typeId },{fields: {displ: 1, displc: 1, sub:1, prts: 1, appId: 1, orgId: 1, as: 1 }});
		check(typeObject, Object);
		if (typeObject) {
			if (!parentId && typeObject.prts && typeObject.prts.length > 0) {
				// creating new MAIN Data, no parent ID has been provided"
				throwError(5018);
			}

			SimLog.findIn(typeObject.sub);
			const subtypes = (typeObject.sub) ? Types.find({ _id: { $in: typeObject.sub } }, {sort: {order: 1}}).fetch() : []; //fields: {calc: 1, initcalc: 1, manualcalc: 1, as: 1, defVal: 1, link: 1 }
			// console.log("EXISTING SUBTYPES", {subtypes, newData});

			const iter = (newData) ? newData.length : 1;
			let quotaIterAdjust = 0; // this number will be adjusted negativelly in case a creation is not done. This should make the quota calculation more acurate.
		  const idsArray = [];

			//check quotas
			const workspace = Workspaces.findOne({ _id: typeObject.orgId }, {fields: { "billing": 1, billUsr: 1}});
			const currentWorkspaceQuotaUse = Quotas.wsQuotaUse(workspace._id);
			const currentWorkspaceQuota = Quotas.dataQuotas(workspace.billing);
				// check in 2 go as the typeTheoreticalQuotaUse is much more expansive db-call wise to calculate and most of the time people remain under quota
			if((currentWorkspaceQuotaUse + (iter*subtypes.length)) >= currentWorkspaceQuota || (currentWorkspaceQuotaUse + (iter*Quotas.typeTheoreticalQuotaUse(typeId))) >= currentWorkspaceQuota){
				InternalNotifications.notifyRole("org-billing", workspace._id, 'notify_send_too_much_data', {ws_name: workspace.name || Locale.translateForUser (Meteor.users.findOne({_id: workspace.billUsr}, {fields: {profile: 1}}), 'ws_name_placeholder'), ws_urlid: workspace.urlid}, "critical", "dataOverQuota");
				throwError(5019);
			}

			//build the parent array
			let prts = null;
			if (parentId) {
				const parent = DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).findOne({ _id: parentId }, {fields: {prts: 1, typeId: 1}});
				if(parent){
					if(parent.prts && parent.prts.length > 0){
						prts = parent.prts.slice(0); //clone
						prts.push(parent._id);
					}else{
						prts = [parentId];
					}
				}else throwError(5023);
			}

			createNewRecord:for (let i = 0; i < iter; i++) {
				const modDate = (new Date()).toISOString();

				if(prts && prts.length > 0 && SystemFields.isSingletonObject(typeObject.as)){
					const dataExisting = DataManager.getCollection(typeObject._id).findOne({ prts: prts[prts.length - 1] });
					if(dataExisting && dataExisting._id){
						console.log("Singleton object (panel) already exists while creating data record. Returning existing _id instead of creation, ", dataExisting._id);
						quotaIterAdjust--;
						idsArray.push(dataExisting._id);
						continue createNewRecord; // don't create a panel that already exists, skip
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

				const afterInsert = []; // here, we add functions that need to be called with the new ID once known

				// console.log("insertData DEBUG", {newDataObject, newDataValues});
				for(let s = 0; s < subtypes.length; s++){
					const subType = subtypes[s];
					// set default value first
					// if a value has been provided, process it (skip object for now, they have to be created at the end)
					if(!SystemFields.isFieldType(subType, 'object')){
						const hasValue = newDataValues && !_.isUndefined(newDataValues[subType._id]) && !_.isNull(newDataValues[subType._id]);
						if(subType.as == "order"){
							//add new order field: generate correct position
							const countQuery = {typeId: newDataObject.typeId};
							if(newDataObject.prts && newDataObject.prts.length > 0){ countQuery.prts = newDataObject.prts; }

							// define the new order of things
							const maxOrder = DataManager.getCollection(newDataObject.typeId).find(countQuery, {fields: {_id: 1}}).count()+1; // +1 as we are currently adding one
							const inputOrder = (hasValue)? parseInt(newDataValues[subType._id]): null;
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
								DataManager.getCollection(newDataObject.typeId).update(countUpdateQuery, { $inc: { [subType._id]: 1 } }, { multi: true });
							}
							newDataObject[subType._id] = newOrder;
						}else if(subType.as == "identicode" || subType.as == "identitext" && (!options.isImport || !hasValue)){

							//add new order field: generate correct position
							const countQuery = {typeId: newDataObject.typeId};
							if(!(subType.opts && subType.opts.globalIncr)){
								if(newDataObject.prts && newDataObject.prts.length > 0){
									countQuery.prts = newDataObject.prts;
								}
							}

							// define the new order of things
							const prevData = DataManager.getCollection(newDataObject.typeId).findOne(countQuery, {sort: {[subType._id]: -1}, fields: {_id: 1, [subType._id]: 1}});

							if(subType.as == "identicode"){
								newDataObject[subType._id] = (prevData && parseInt(prevData[subType._id]) || (DataManager.getCollection(newDataObject.typeId).find(countQuery, {fields: {_id: 1}}).count() || 0)) + 1; // +1 as we are currently adding one -> starts at 1 as well
							}else if(subType.as == "identitext"){
								if(subType.opts && subType.opts.numIncr){ // increment only the last numbers, keeping non-significant 0s
									// based on solution at https://stackoverflow.com/questions/29134222/javascript-increment-numbers-at-end-of-alphanumeric-string
									let hasValueIncremented = false;
									if(prevData && prevData[subType._id]){
										newDataObject[subType._id] = prevData[subType._id].replace(/(\d+)$/, function (match, n) { // replace using pattern
											let length = (''+match).length;
											const value = parseInt(match, 10)+1;
											if((''+value).length > length) return null;//length ++; // we ran out of digits, don't add a digit, it's nice but it does not work with mongo sort for the next document created. fallback on alphanumeric increment
											else hasValueIncremented = true;
											return ((new Array(length + 1).join('0')) + value).slice((length) * -1); // return with leading 0s
										});
									}
									// fallback on alphanumeric numbering if no number available, then fallback on counting the number of records for a next-level fallback (This probably would never happen unless there are no records at all :-D)
									if(!hasValueIncremented) newDataObject[subType._id] = prevData && alphaIncrement(prevData[subType._id] || (DataManager.getCollection(newDataObject.typeId).find(countQuery, {fields: {_id: 1}}).count() || 0), true);
								}else{ // increment the entire alphanumerical expression
									newDataObject[subType._id] = prevData && alphaIncrement(prevData[subType._id] || (DataManager.getCollection(newDataObject.typeId).find(countQuery, {fields: {_id: 1}}).count() || 0), (subType.opts && subType.opts.upIncr || false));
								}
							}
						}else if((subType.calc || subType.initcalc) && (!options.isImport || !hasValue)){ // trigger a later calculation unless import mode is activated or there is no value
							afterInsert.push((newRecordId)=>{
								Meteor.call("forceRecalculateData", subType._id, newRecordId);
							});
						}else if(hasValue && SystemFields.canHaveAValue(subType.as) && (!subType.ro || options.isImport)){  // load the value if there is one and the type can take it
							newDataObject[subType._id] = newDataValues[subType._id];
						}else if(subType.hasOwnProperty('defVal')){ // otherwise, check for default
							// console.log("set default value");
							const typeDef = SystemFields.getFieldType(subType.as);
							// generic initalization mechanizm
							if(typeDef && typeDef.defValueInit){
								newDataObject[subType._id] = await typeDef.defValueInit(subType.defVal);
							}else{
								newDataObject[subType._id] = subType.defVal;
							}
						}
					}

					// react to default value of link
					// console.log("backlink default value", {newDataObject, subType});
					if(newDataObject[subType._id] && SystemFields.isFieldType(subType.as, "link") && subType.link){
						const value = newDataObject[subType._id];
						// console.log("BUILD BACKLINK CREATION FUNCTION", {fieldCode: subType._id, value, newDataObject, subType});
						afterInsert.push((newRecordId) => {
							// console.log("UPDATE BACKLINK ON CREATION", {newRecordId});
							DataManager.getCollection(subType.link).update(
								{_id: _.isArray(value) && value.length > 0 && {$in: value} || value /*is a multiple link or simple link*/},
								{$addToSet : { ["link."+subType._id /*this is the field name we use to store linkbacks*/]: newRecordId}},
								{ multi: true }
							);
						})
					}
				}

				// create the Data
				const newId = DataManager.getCollection(newDataObject.typeId).insert(newDataObject);
				idsArray.push(newId);

				Meteor.defer(async () => {

					Meteor.defer(async ()=>{
						// console.log("run propagating functions", afterInsert);
						for (let newIdFunct of afterInsert) {
							if(typeof newIdFunct == "function"){
								await delay(100); // make it a bit slower to give a chance to other things to process
								newIdFunct(newId);
							}
						}
					});

					// create data panels if there is any while we are at it.
					// and while we're in the loop, create tables in case there's any
					// the issue with this is that we don't get the ids back so it should probably only be used for import of new things rather than "copy" of full apps
					for(let s = 0; s < subtypes.length; s++){
						const subType = subtypes[s];
						if (!SystemFields.canHaveAValue(subType.as)) { // cannot have a value, must be an object
							if (!SystemFields.canHaveMultipleData(subType.as)) { // cannot have multiple data, must be a panel or similar
								if (newDataValues && newDataValues[subType._id]) { // there's data here, create with the data!
									// console.log("CREATE SUBDATA 1", subType, newDataValues);
									await DataFunctions.insertNewData(callerId, userId, newId, subType._id, newDataValues[subType._id]);
								} else { // no data, create without data
									if(!options.noSubCreation){
										// console.log("CREATE SUBDATA 2", subType, newDataValues);
										await DataFunctions.insertNewData(callerId, userId, newId, subType._id);
									}
									// else{
									// 	console.log("noSubCreation import mode enabled", subType);
									// }
								}
							} else { // this is a table or other array of objects
								if (newDataValues && newDataValues[subType._id]) { // there's data here, create with the data!
									// console.log("CREATE SUBDATA 3", subType, newDataValues);
									await DataFunctions.insertNewData(callerId, userId, newId, subType._id, newDataValues[subType._id]);
								}
							}
						}
					}

					DisplayValueTools.updateDisplayValueIfNecessary(newId, typeObject, typeObject.sub);

					try{
						_.each(typeObject.sub, subTypeId => _.each(calculationValueChangedRootIdIfNecessary(newId, subTypeId), item => recalculateData('RD3', callerId, userId, ...item))) // recalculateData is async
					}catch(error){
						error.simMessage = "ERROR while performing calculation";
						Meteor.call("logError", error, {environement: "server", callerId, userId, parentId, typeId, newData, options}, (logErrorError, logErrorResult)=>{
							console.log(error.simMessage, {error, logErrorError, logErrorResult});
						});
					}
				});

				if(iter > 5) await delay(100); // slow down big insertions to give database time to ingest and server to process other things
			}

			// return ready ids and process additional insert after to speed up response
			Meteor.defer(() => {
				// add these new data objects as sub-data of its parent
				if(parentId) DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).update({ _id: parentId }, { $addToSet: {[typeObject._id]: { $each: idsArray }}});

				// update stats and quotas
				Workspaces.update({ _id: typeObject.orgId }, { $inc: { "billing.objUsage": (iter + quotaIterAdjust) * ((typeObject && typeObject.sub && typeObject.sub.length) || 0) } });
				Types.update({ _id: typeObject._id }, { $inc: { quotaUse: (iter + quotaIterAdjust) } });
			});

			switch(idsArray.length){
				case 0: return null;
				case 1: return idsArray[0];
				default: return idsArray;
			}
		}
	},
	updateData: async function(trackId, callerId, userId, typeId, dataId, field, value){
		SimLog.path({trackId, callerId, userId, dataId, field});
		check(trackId, String);
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, String);
		check(value, Match.Any);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		if(data){
			SystemRoles.checkHasRight('edit', 'data', data, userId, 271);
			const fieldType = Types.findOne(field, {fields: {constFilt: 1, reqFilt: 1, as: 1}});

			if(data && (fieldType && FilterTools.validateRequired(data, fieldType) && await FilterTools.validateUniqueness(fieldType, dataId, value) && FilterTools.validateConstraints(fieldType, value) && FilterTools.validateValueConstraints(data, fieldType, value)) || (!!~dbSchema.DATA.Single.indexOf(field))){
				return UpdateDataFunctions.updateData("UDFUD13", callerId, userId, typeId, dataId, field, value);
			}else throwError(5020, {loc: "5020-4", data, fieldType, trackId, callerId, userId, typeId, dataId, field, value});
		}else throwError(5022, {dataId, field, trackId, trace: (new Error).stack});
	},
	addData: async function(callerId, userId, typeId, dataId, field, value, uniqueFlag){
		SimLog.path({callerId, userId, dataId, field, value, uniqueFlag});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, String);
		check(value, Match.Any);
		check(uniqueFlag, Match.Maybe(Boolean));

		const data = DataManager.getCollection(typeId).findOne(dataId);
		SystemRoles.checkHasRight('edit', 'data', data, userId, 272);

		const fieldType = Types.findOne(field, {fields: {constFilt: 1, reqFilt: 1, as: 1}});

		if(data && (fieldType && FilterTools.validateRequired(data, fieldType) && await FilterTools.validateUniqueness(fieldType, dataId, value) && FilterTools.validateConstraints(fieldType, value) && FilterTools.validateValueConstraints(data, fieldType, value)) || (!!~dbSchema.DATA.Array.indexOf(field))){
			return UpdateDataFunctions.addData(callerId, userId, typeId, dataId, field, value, uniqueFlag);
		}else throwError(5020, {loc: "5020-5", data, fieldType, callerId, userId, typeId, dataId, field, value, uniqueFlag});
	},
	removeData: async function(callerId, userId, typeId, dataId, field, value){
		SimLog.path({callerId, userId, dataId, field, value});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, String);
		check(value, Match.Any);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		SystemRoles.checkHasRight('edit', 'data', data, userId, 273);

		const fieldType = Types.findOne(field, {fields: {constFilt: 1, reqFilt: 1, as: 1}});

		if(data && (fieldType && FilterTools.validateRequired(data, fieldType) && await FilterTools.validateUniqueness(fieldType, dataId, value) && FilterTools.validateConstraints(fieldType, value) && FilterTools.validateValueConstraints(data, fieldType, value)) || (!!~dbSchema.DATA.Array.indexOf(field))){
			return UpdateDataFunctions.removeData(callerId, userId, typeId, dataId, field, value);
		}else throwError(5020, {loc: "5020-6", data, fieldType, callerId, userId, typeId, dataId, field, value});
	},
	deleteData: function (callerId, userId, typeId, dataId) { // TODO should it be deleted or marked for deletion after a grace period?
		SimLog.path({callerId, userId, dataId: (_.isArray(dataId) && dataId.length) || dataId});
		check(dataId, Match.OneOf(Match.DocumentId, [Match.DocumentId]));

		_.isArray(dataId) && SimLog.findIn(dataId);
		// console.log("DELETE DATA", dataId);
		const typeObject = Types.findOne({ _id: typeId },{fields: {_id: 1, sub:1, prts: 1, orgId: 1}});
		DataManager.getCollection(typeId).find({ _id: (_.isArray(dataId))? {$in: dataId} : dataId }).forEach((dataObject)=>{

			const processAfterDelete = [];
			// console.log("DELETE DATA TYPE", typeObject, typeObject.sub);
			if (typeObject && typeObject.sub && typeObject.sub.length && typeObject.sub.length > 0) {
				SimLog.findIn(typeObject.sub);
				Types.find({ _id: {$in: typeObject.sub} }, { fields: { _id: 1, as: 1, link: 1 } }).forEach((subType)=>{
					//delete all sub-objects
					// console.log("DELETE DATA SUB OBJECTS", dataObject, subType, SystemFields.isFieldType(subType.as, "object"), dataObject[subType._id], _.isArray(dataObject[subType._id]));
					if (SystemFields.isFieldType(subType.as, "object") &&  dataObject[subType._id] && _.isArray(dataObject[subType._id])) {
						for(let i = 0; i < dataObject[subType._id].length; i++){
							// console.log("DELETE DATA ONE SUB OBJECT", dataObject[subType._id][i]);
							DataFunctions.deleteData(callerId, userId, subType._id, dataObject[subType._id][i]);
						}
					}else if(SystemFields.isFieldType(subType.as, "file")){
						// remove old file if it had one
						if(dataObject[subType._id] && dataObject[subType._id].url){
							FileToolsServer.removeS3Document(dataObject.orgId, dataObject[subType._id]); //TODO if returns false, log error
						}
					}else if(subType.as == "order"){
						// update other orders if there is any order sub-type
						const query = {[subType._id]: { $gt: dataObject[subType._id]}, prts: { $exists: false }, appId: dataObject.appId};
						if(dataObject.prts && dataObject.prts.length > 0){
							const parentData = DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).findOne({ _id: dataObject.prts[dataObject.prts.length - 1] });
							if(parentData){
								SimLog.findIn(parentData.sub);
								query._id = { $in: parentData.sub };
							}
						}

						DataManager.getCollection(typeObject._id).update(query, { $inc: { [subType._id]: -1 } }, { multi: true });
					}else if(SystemFields.isFieldType(subType.as, "link")){
						if(dataObject[subType._id] && dataObject[subType._id].length > 0){
							const linked = _.ensureArray(dataObject[subType._id]);
							if(linked.length > 0){
								const linkId = subType.link;
								processAfterDelete.push(()=>{
									console.log("removed back links on deletion of data item", {linkId, linked, subTypeId: subType._id, dataObjectId: dataObject._id, results: DataManager.getCollection(linkId).update(
										{ _id: {$in: linked}},
										{ $pull : { ["link."+subType._id /*this is the field name we use to store linkbacks*/]: dataObject._id }},
										{ multi: true }
									)});
								});
							}
						}
					}
				});

				const rootIds = []; // need to be defined outside of a block so that defer knows about it later

				//keep track of calculations depending on that fields
				_.each(typeObject.sub,
					(subTypeId) => {
						try{
							const newDataRootId = calculationValueChangedRootIdIfNecessary(dataObject._id, subTypeId)
							if(newDataRootId && newDataRootId[1] && (newDataRootId[1]._id != dataObject._id)) rootIds.push(newDataRootId);
						}catch(error){
							error.simMessage = "ERROR while performing calculation during deletion";
							Meteor.call("logError", error, {environement: "server", callerId, userId, typeId, dataId}, (logErrorError, logErrorResult)=>{
								console.log(error.simMessage, {error, logErrorError, logErrorResult});
							});
						}
					}
				);

				//remove from parent
				if (dataObject.prts && dataObject.prts.length > 0 && typeObject.prts && typeObject.prts.length > 0){
					DataManager.getCollection(typeObject.prts[typeObject.prts.length - 1]).update({ _id: dataObject.prts[dataObject.prts.length - 1] }, { $pull: {[typeObject._id]: dataId} });
				}

				//finally, delete object from collection
				try{
					DataManager.getCollection(dataObject.typeId).remove(dataObject._id);

					if(processAfterDelete && processAfterDelete.length > 0){
						for (var i = 0; i < processAfterDelete.length; i++) {
							processAfterDelete[i]();
						}
					}

					Types.update({ _id: typeObject._id }, { $inc: { quotaUse: -1 } });
					if(typeObject.sub && typeObject.sub.length){
						Workspaces.update({ _id: typeObject.orgId }, { $inc: { "billing.objUsage": -1 * typeObject.sub.length } });
					}

				}catch(error){
					error.simMessage = "ERROR DELETING DATA ITEM";
					Meteor.call("logError", error, {environement: "server"}, (logErrorError, logErrorResult)=>{
						console.log(error.simMessage, {error, logErrorError, logErrorResult});
					});
				}

				Meteor.defer(() => {
					if(rootIds && rootIds.length>0){
						//trigger recalculation after deletion
						// Meteor.setTimeout(() => {
							//SimLog.timeout(22);
							_.each(rootIds, (items) =>{
								if(items && items.length>0){
									_.each(items, (item) =>{
										recalculateData('RD4', callerId, userId, ...item); // recalculateData is async
									});
								}
							});
						// }, 2000);
					}
				});
			}
		});

		return true;
	},
	getDataIdsOfSearch: function (callerId, userId, typeId, parentId, filter, text){
		SimLog.path({callerId, userId, typeId, parentId, filter});
		check(typeId, Match.DocumentId);
		check(parentId,  Match.Maybe(Match.DocumentId));
		check(filter, Match.Maybe([Match.Maybe(Object)])); //TODO MAYBE A SECURITY ERROR HERE AS FILTERS ARE SENT FROM CLIENT AND ONLY SPARSE CHECKING IS DONE
		check(text, Match.Maybe(String));

		const queryFilt = { typeId: typeId, override: {$ne: true}};

		const rebuiltFilters = FilterTools.rebuildFilter(filter)
		if(rebuiltFilters){
			if(rebuiltFilters.$and) queryFilt.$and = rebuiltFilters.$and;
			else if(rebuiltFilters.$or) queryFilt.$or = rebuiltFilters.$or;
		}

		if(text && text.length && text.length > 0){
			queryFilt.$text = {
				$search: text,
				// $language: MongoUtils.languageTextSearchCheck(lang && lang.split("-")[0]),
			};
		}

		if(parentId) queryFilt.prts = parentId;

		// in case of restrictions on data visibility
		const type = Types.findOne(typeId, {fields: {appId: 1}});
		if(!SystemRoles.hasRight('view', 'all-data', [typeId, type.appId], this.userId, 637) && SystemRoles.hasRight('view', 'self-data', [typeId, type.appId], this.userId, 389)){
			queryFilt.by = this.userId;
		}

		return DataManager.getCollection(typeId).find(queryFilt, {fields: {_id: 1}}).map((d)=>{return d._id});
	},
	mailLinkBulk: function(callerId, userId, typeId, dataIds){
		SimLog.path({callerId, userId, typeId});
		check(typeId, Match.DocumentId);
		check(dataIds,  [Match.DocumentId]);
		const dest = []

		const mainType = Types.findOne({_id: typeId}, {fields: {sub: 1}});
		if(mainType && mainType.sub && mainType.sub.length > 0){
			SimLog.findIn(mainType.sub);
			const emailTypes = Types.find({_id: {$in: mainType.sub}, as: "email"});
			if(emailTypes.count() > 0){
				SimLog.findIn(dataIds);
				DataManager.getCollection(typeId).find({typeId: typeId, _id: {$in: dataIds}}, {fields: _.object(emailTypes.map(t=>[t._id, 1]))/*map email fields to object, no need to extract the entire database*/}).forEach((d)=>{
					emailTypes.forEach((t)=>{
						const valRow = d[t._id];
						if(valRow){
							const val = (""+valRow).trim();
							if(val.length > 0 && RegexpValidate.email(val)){
								dest.push(val);
							}
						}
					});
				});
			}
		}
		// console.log("Sending list of " + (dest && dest.length || "_0_") + " emails for bulk emailing.");
		return dest;
	},
	dataGetBulk: function(callerId, userId, typeId, dataIds, fieldId){
		SimLog.path({callerId, userId, typeId});
		check(typeId, Match.DocumentId);
		check(dataIds,  [Match.DocumentId]);
		const mainType = Types.findOne({_id: typeId}, {fields: {_id: 1}});
		if(!!mainType){
			// const data =
			return DataManager.getCollection(typeId).find({typeId: typeId, _id: {$in: dataIds}}, {fields: {[fieldId]: 1}}).map(d=> d[fieldId]);
			// console.log("dataGetBulk", data);
			// return data;
		}
	},

	/*TODO add method to get data from one specific field*/

	canDirectAccessData: function(callerId, userId, typeId, dataIdOrValue){
		SimLog.path({callerId, userId, typeId, dataIdOrValue});
		check(typeId, Match.DocumentId);
		check(dataIdOrValue, String);
		const type = Types.findOne({_id: typeId}, {fields: {_id: 1, direct: 1}});

		if(type.direct && _.isArray(type.direct) && type.direct.length > 0){
			const filters = {typeId: typeId, $or: []};
			SimLog.findIn(type.direct);
			const directFields = Types.find({_id: {$in: type.direct}}).fetch();
			for(let i = 0; i < type.direct.length; i++) {
				const fieldId = type.direct[i];
				// if field is a number-compatible, ensure number is in a numeric field as well (so that phone numbers in a text field starting as +33 or 06 don't get shortened
				if(fieldId.length == 17){ //17 is the length of an id, only check id fields, not '_id' default.
					const directField = _.findWhere(directFields, {_id: fieldId});
					if(TypeCheck.isNumber(dataIdOrValue) && SystemFields.isNumericField(directField.as)){
						filters.$or.push({[fieldId]: parseFloat(dataIdOrValue)}); //convert to number if field is a number stored
					} else {
						filters.$or.push({[fieldId]: dataIdOrValue});
					}
				} else {
					filters.$or.push({[fieldId]: dataIdOrValue});
				}
			}

			return _.compact(DataManager.getCollection(typeId).find(filters, {fields: {_id: 1, by: 1, typeId: 1, override: 1, displ: 1, displc: 1, mod: 1}}).map((data)=>{
				return !!(data && data._id && data.typeId) && SystemRoles.hasRight('view', 'data', data, userId, 241) && data
			}));
		}
	},
}

// Meteor.method("insertNewDataOverHTTP", function(apiKey, appId, parentId, typeId, newData){
// 	check(apiKey, String);
// 	check(appId, Match.DocumentId);
// 	check(parentId, Match.Maybe(String));
// 	check(typeId, Match.DocumentId);
// 	check(newData, Match.Maybe(Match.OneOf(Object,[Object])));
//
// 	SimLog.path({apiKey, appId, parentId, typeId, newData: (_.isArray(newData) && newData.length) || JSON.stringify(newData)});
//   const user = Meteor.users.findOne({ apiKey: apiKey});
//   if(appId && user){
//     SystemRoles.checkHasRight('create', 'data', appId, user._id, 274);
//     return Meteor.call("insertNewData", parentId, typeId, newData);
//   }
//   return "Access denied";
// }, {
//   url: "/rest/data/insert",
//   getArgsFromRequest(request) {
//     // Let's say we want this function to accept a form-encoded request with
//     // fields named `a` and `b`.
//     const content = request.body;
//     // Since form enconding doesn't distinguish numbers and strings, we need
//     // to parse it manually
//     return [content.apiKey, content.appId, content.parentId, content.typeId, content.newData];
//   }
// });


Meteor.methods({
	insertNewData: async function (parentId, typeId, newData, options = {}) {
		SimLog.path({parentId, typeId, newData: (_.isArray(newData) && newData.length) || newData});
		check(parentId, Match.Maybe(String));
		check(typeId, Match.DocumentId);
		check(newData, Match.Maybe(Match.OneOf(Object,[Object])));
		check(options, Match.Maybe(Object));
		//TODO check newData is the correct shape
		SystemRoles.checkHasRight('create', 'data', typeId, Meteor.user(), 339);

		return await DataFunctions.insertNewData(Meteor.userId(), Meteor.userId(), parentId, typeId, newData, options);
	},
	insertNewDataOnServer: function (parentId, typeId, newData, options = {}) {
		SimLog.path({parentId, typeId, newData: (_.isArray(newData) && newData.length) || newData});
		check(parentId, Match.Maybe(String));
		check(typeId, Match.DocumentId);
		check(newData, Match.Maybe(Match.OneOf(Object,[Object])));
		check(options, Match.Maybe(Object));

		//security is handled by the next meteor call. This one is just a shortcut to force server side
		// console.log("insertNewDataOnServer", parentId, typeId, newData, options);
		return Meteor.call("insertNewData", parentId, typeId, newData, options);
	},
	// ensureDataCollectionSetupOnServer: function(typeId){
	// 	SimLog.path({typeId});
	// 	check(typeId, Match.DocumentId);
	// 	SystemRoles.checkHasRight('view', 'type', typeId, Meteor.user(), 465);
	//
	// 	return !! DataManager.getCollection(typeId);
	// },
	updateData: async function(trackId, typeId, dataId, field, value){
		SimLog.path({trackId, dataId, field});
		check(trackId, String);
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, Match.DocumentId);
		check(value, Match.Any);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		SystemRoles.checkHasRight('edit', 'data', data, Meteor.user(), 340);

		return await DataFunctions.updateData("DFUD14", Meteor.userId(), Meteor.userId(), typeId, dataId, field, value);
	},
	updateDataOnServer: async function(typeId, dataId, field, value){
		SimLog.path({dataId, field});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, Match.DocumentId);
		check(value, Match.Any);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		SystemRoles.checkHasRight('edit', 'data', data, Meteor.user(), 585);

		return await DataFunctions.updateData("DFUD15", Meteor.userId(), Meteor.userId(), typeId, dataId, field, value);
	},
	addData: async function(typeId, dataId, field, value, uniqueFlag){
		SimLog.path({dataId, field});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, Match.DocumentId);
		check(value, Match.Any);
		check(uniqueFlag, Boolean);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		SystemRoles.checkHasRight('edit', 'data', data, Meteor.user(), 341);

		return await DataFunctions.addData(Meteor.userId(), Meteor.userId(), typeId, dataId, field, value, uniqueFlag);
	},
	removeData: async function(typeId, dataId, field, value){
		SimLog.path({dataId, field});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(field, Match.DocumentId);
		check(value, Match.Any);

		const data = DataManager.getCollection(typeId).findOne(dataId);
		SystemRoles.checkHasRight('edit', 'data', data, Meteor.user(), 342);

		return await DataFunctions.removeData(Meteor.userId(), Meteor.userId(), typeId, dataId, field, value);
	},
	deleteData: function (typeId, dataId) { // TODO should it be deleted or marked for deletion after a grace period?
		SimLog.path({ dataId: ((_.isArray(dataId) && dataId.length) || dataId)});
		check(typeId, Match.OneOf(Match.DocumentId));
		check(dataId, Match.OneOf(Match.DocumentId, [Match.DocumentId]));

		SystemRoles.checkHasRight('delete', 'data', (_.isArray(dataId))? typeId : DataManager.getCollection(typeId).findOne({ _id: dataId }), Meteor.user(), 343);

		return DataFunctions.deleteData(Meteor.userId(), Meteor.userId(), typeId, dataId);
	},
	getDataIdsOfSearch: function(typeId, parentId, filter, text){
		SimLog.path({typeId, parentId, filter});
		check(typeId, Match.DocumentId);
		check(parentId,  Match.Maybe(Match.DocumentId));
		check(filter, Match.Maybe([Match.Maybe(Object)])); //TODO MAYBE A SECURITY ERROR HERE AS FILTERS ARE SENT FROM CLIENT AND ONLY SPARSE CHECKING IS DONE
		check(text, Match.Maybe(String));

		SystemRoles.checkHasRight('view', 'data', typeId, Meteor.user(), 336);

		return DataFunctions.getDataIdsOfSearch(Meteor.userId(), Meteor.userId(), typeId, parentId, filter, text);
	},
	mailLinkBulk: function(typeId, dataIds){
		SimLog.path({typeId});
		check(typeId, Match.DocumentId);
		check(dataIds, [Match.DocumentId]);
		SystemRoles.checkHasRight('view', 'data', typeId, Meteor.user(), 337);

		return DataFunctions.mailLinkBulk(Meteor.userId(), Meteor.userId(), typeId, dataIds);
	},
	dataGetBulk: function(typeId, dataIds, fieldId){
		SimLog.path({typeId});
		check(typeId, Match.DocumentId);
		check(dataIds, [Match.DocumentId]);
		check(fieldId, String);
		SystemRoles.checkHasRight('view', 'data', typeId, Meteor.user(), 337);

		return DataFunctions.dataGetBulk(Meteor.userId(), Meteor.userId(), typeId, dataIds, fieldId);
	},
	canDirectAccessData: function(typeId, dataIdOrValue){
		SimLog.path({typeId, dataIdOrValue});
		check(typeId, Match.DocumentId);
		check(dataIdOrValue, String);
		SystemRoles.checkHasRight('view', 'data', typeId, Meteor.user(), 338);

		return DataFunctions.canDirectAccessData(Meteor.userId(), Meteor.userId(), typeId, dataIdOrValue);
	}
});

export const UpdateDataFunctions = {
	updateData: function (trackId, callerId, userId, typeId, dataId, fieldCodes, values) {
		SimLog.path({trackId, callerId, userId, typeId, dataId, fieldCodes});
		check(trackId, String);
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(fieldCodes, Match.OneOf(String, [String]));
		check(values, Match.OneOf(Match.Any, [Match.Any]));

		if (Meteor.isDevelopment && values == "[object Object]") console.warn("WARN updateData, value is object...", trackId, JSON.stringify(values));

		const isValuesArray = TypeCheck.isArray(fieldCodes);

		const fieldCodesArray = (isValuesArray) ? fieldCodes : [fieldCodes];
		const valuesArray = (isValuesArray) ? values : [values];

		if (fieldCodesArray.length != valuesArray.length)
			throwError(5053, {trackId, collection: 'data.'+typeId, fieldCode, values, callId: 'e5053_14'});

		const isDynamicField = _.intersection(dbSchema.DATA.Single,fieldCodesArray).length <= 0;

		const data = DataManager.getCollection(typeId).findOne(dataId);
			if(!data) throwError(5054, {trackId, collection: 'data.'+typeId, objectId: dataId, callId: 'e5054_15', trace: (new Error).stack});

		const dataType = Types.findOne({ _id: typeId });
		const types = dataType.sub;

		for (let f = 0; f < fieldCodesArray.length; f++) {
			const fieldCode = fieldCodesArray[f];

			const splittedField = fieldCode.split(".");
			const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

			if(isDynamicField && !(dataType && ~types.indexOf(fieldCode))) {
				console.log("ERROR FIELD CODE",
					{
						isDynamicField, dataType, types, fieldCode,
						isFieldCodeInType: !(dataType && ~types.indexOf(fieldCode)),
						result: isDynamicField && !(dataType && ~types.indexOf(fieldCode))
					}
				);
				// security, has the fieldCode been tempered with?
				throwError(5055, {trackId, collection: 'data.'+typeId, fieldCode: fieldCode, callId: 'e5055_16'});
			}
		}

		const now = (new Date()).toISOString();
		const set = { mod: now, modby: userId };

		for (let f = 0; f < fieldCodesArray.length; f++) {
			const fieldCode = fieldCodesArray[f];
			const value = valuesArray[f];
			const subType = ((types && ~types.indexOf(fieldCode)) && Types.findOne({_id: fieldCode})) || null;


			if(!(types && ~types.indexOf(fieldCode))){ // The field is a fixed field, not a dynamic one defined in Types

				//ensure any number is recorded as a number
				if (TypeCheck.isNumber(value)) { // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side and underscore checks inner type, not actual content.
					set[fieldCode] = parseFloat(value);
				} else {
					set[fieldCode] = value;
				}
			}else{ // The field is a dynamic field defined in Types
				// if field is a number-compatible, ensure number is in a numeric field as well (so that phone numbers in a text field starting as +33 or 06 don't get shortened
				if (TypeCheck.isNumber(value) && SystemFields.isNumericField(subType.as)) {
					const precision = subType.opts && subType.opts.step || SystemFields.getPrecision(subType.as);
					if(precision){
						const factor = 1/precision;
						set[fieldCode] = Math.round(parseFloat(value)*factor)/factor;
					}else{
						set[fieldCode] = parseFloat(value);
					}
				} else {
					set[fieldCode] = value;
				}

				if(subType && subType.as == "order"){  //make sure order is logical
					const oldOrder = data[fieldCode];

					const countQuery = {typeId: typeId};
					if(data.prts && data.prts.length > 0){ countQuery.prts = data.prts; }

					// define the new order of things
					const maxOrder = DataManager.getCollection(typeId).find(countQuery, {fields: {_id: 1}}).count(); // not +1 as the total number of items will remain the same, no addition
					const inputOrder = (!_.isUndefined(value) && !_.isNull(value) && !_.isNaN(value))? parseInt(value): null;
					// if order is input, get it, but not more than max, if not, get default value if there is one, otherwise, get max, nothing should be less than 1 anyway
					const newOrder = Math.max(1,((inputOrder !== null)? Math.min(maxOrder, inputOrder) : ((subType.hasOwnProperty('defVal') && subType.defVal > -1 && _.isNumber(subType.defVal))? subType.defVal : maxOrder)));
					if(Meteor.isDevelopment) console.log("update orders", {countQuery: countQuery, fieldCode: fieldCode, oldOrder: oldOrder, newOrder: newOrder, maxOrder: maxOrder, value: value, inputOrder: inputOrder});

					set[fieldCode] = newOrder;

					if(newOrder != oldOrder){
						const query = {typeId: data.typeId, appId: data.appId};
						const orderType = Types.findOne({_id: data.typeId}, {fields: {prts: 1}});
						// define if there's a parent type or not
						if(data.prts && data.prts.length > 0 && orderType.prts && orderType.prts.length > 0){
							const parentData = DataManager.getCollection(orderType.prts[orderType.prts.length - 1]).findOne({ _id: data.prts[data.prts.length - 1] }, {fields: {sub: 1}});
							check(parentData, Object);
							SimLog.findIn(parentData.sub);
							query._id = { $in: parentData.sub || [] };
						}else{
							query.prts = { $exists: false };
						}

						query[fieldCode] = (newOrder > oldOrder) ? { $gt: oldOrder, $lte: newOrder } : { $gte: newOrder, $lt: oldOrder };

						// first get the elements that needs shifting
						const dataCollection = DataManager.getCollection(query.typeId);
						const shiftingData = dataCollection.find(query, {fields: {_id: 1}}).map(d => d._id);

						if(shiftingData && shiftingData.length > 0){
							// then shift the elements
							dataCollection.update({_id: { $in: shiftingData}}, { $inc: { [fieldCode]: ((newOrder > oldOrder)? -1 : 1) } }, { multi: true });

							// update shifted elements display value or calculations
							Meteor.defer(() => {
								// check for display value refresh, check if necessary once for all data
								const refreshDisplay = dataType && dataType.displ && !!~dataType.displ.indexOf(fieldCode);
								const refreshColor = dataType && dataType.displc && dataType.displc == fieldCode;

								// check if any formula in the db has this typeId as an element of it calculation
								const calcTriggerTypes = Types.find({calc: true, "formula.typeId": fieldCode}, {sort: {order: 1}}).fetch();
								const refreshCalc = calcTriggerTypes && calcTriggerTypes.length && calcTriggerTypes.length > 0;

								// if anything to do, iterate throught the list and launch
								if(refreshDisplay || refreshColor || refreshCalc){

									// if so, grab the rest of the data for processing
									const changedType = refreshCalc && Types.findOne({_id: fieldCode});
									const changedParentType = refreshCalc && Types.findOne({_id: changedType.prts[changedType.prts.length-1]});

									for (let shiftedDataId of shiftingData) {
										if(refreshDisplay){ DisplayValueTools.updateDisplayValue(shiftedDataId, dataType._id); }
										if(refreshColor){ DisplayValueTools.updateDisplayColor(shiftedDataId, dataType._id); }

										if(refreshCalc){ // trigger calculations on server //TODO extract to a separate job runner?
											try{
												_.each(calculationValueChangedRootId(shiftedDataId, calcTriggerTypes, changedType, changedParentType),	item => recalculateData('RD5', callerId, userId, ...item)); // recalculate Data is async
											}catch(error){
												error.simMessage = "ERROR while performing calculation during value update";
												Meteor.call("logError", error, {environement: "server", trackId, callerId, userId, typeId, dataId, fieldCodes, values}, (logErrorError, logErrorResult)=>{
													console.log(error.simMessage, {error, logErrorError, logErrorResult});
												});
											}
										}
									}
								}
							});
						}
					}
				}else if(SystemFields.isHtmlField(subType.as)){
					set[fieldCode] = sanitizeHtml(set[fieldCode]);
				}else if(SystemFields.isFieldType(subType.as, "file")){
					//check url validity: is the new file in amazonaws of Simitless
					if(value && !s.startsWith(value.url, Meteor.settings.S3.url)) //this settings only accessible from server so it cannot be checked before...
						throwError(5120, {trackId});
					// remove old file if it had one
					if(data[fieldCode] && data[fieldCode].url){
						FileToolsServer.removeS3Document(data.orgId, data[fieldCode]); //TODO if returns false, log error
					}
				}else if(SystemFields.isFieldType(subType.as, "link")){
					if(!_.isEqual(data[fieldCode], value)){
						// if(Meteor.isDevelopment) console.log("UPDATE BACKLINK DATA", {prevValue: data[fieldCode], fieldCode, value, data, dataType, subType});
						// remove old backlink
						const removedVals = _.difference(_.ensureArray(data[fieldCode]), _.ensureArray(value)); // only get the values that were removed from the new value
						if(removedVals.length > 0){
							console.log("removed back link", removedVals, DataManager.getCollection(subType.link).update(
								{ _id: {$in: removedVals}},
								{ $pull : { ["link."+fieldCode /*this is the field name we use to store linkbacks*/]: data._id }},
								{ multi: true }
							));

							// trigger eventual backlink calculations on server before we lose track of old value //TODO extract to a separate job runner?
							if(dataType && dataType.sub && dataType.sub.indexOf(fieldCode >= 0)){
								const dataToRecalculate = calculationValueChangedRootIdIfNecessary(dataId, fieldCode);
								Meteor.defer(() => {
									try{
										_.each(dataToRecalculate,	item => recalculateData('RD9', callerId, userId, ...item)); // recalculateData is async
									}catch(error){
										error.simMessage = "ERROR while performing calculation during link update";
										Meteor.call("logError", error, {environement: "server", trackId, callerId, userId, typeId, dataId, fieldCodes, values}, (logErrorError, logErrorResult)=>{
											console.log(error.simMessage, {error, logErrorError, logErrorResult});
										});
									}
								});
							}
						}

						Meteor.defer(() => {
							// set new backlink
							DataManager.getCollection(subType.link).update(
								{ _id: _.isArray(value) && value.length > 0 && {$in: value} || value /*is a multiple link or simple link*/ },
								{ $addToSet : { ["link."+fieldCode /*this is the field name we use to store linkbacks*/]: data._id }},
								{ multi: true }
							);
						});
					}else{
						// if(Meteor.isDevelopment) console.log("BACKLINK VALUE UNCHANGED", {prevValue: data[fieldCode], value, data});
					}
				}
			}

		}

		// loop again to handle history (double loop is less efficient but makes for cleaner code for now...)
		const history = {until: now, by: userId, objectId: dataId, typeId: typeId};
		let hasHistoryToSave = false;
		for (let f = 0; f < fieldCodesArray.length; f++) {
			const fieldCode = fieldCodesArray[f];
			const subType = fieldCode && (fieldCode.length == 17) && Types.findOne({_id: fieldCode}, {fields: {nohistory: 1}});
			if(subType && !subType.nohistory || !subType){
				DottedFields.set(history, fieldCode, /*previousValue = */ DottedFields.get(data, fieldCode));
				hasHistoryToSave = true;
			}
		}
			// console.log("HISTORY",
		if(hasHistoryToSave) DataManager.getHistoryCollection(typeId).insert(history);
		// }

		// console.log("SET",
		DataManager.getCollection(typeId).update({_id: dataId}, {$set : set});

		if(isDynamicField){
			Meteor.defer(() => {
				// check for display value refresh
				DisplayValueTools.updateDisplayValueIfNecessary(dataId, dataType, fieldCodesArray);

				// trigger calculations on server //TODO extract to a separate job runner?
				for(let g = 0; g< fieldCodesArray.length; g++){
					if(dataType && dataType.sub && dataType.sub.indexOf(fieldCodesArray[g] >= 0)){
						try{
							_.each(calculationValueChangedRootIdIfNecessary(dataId, fieldCodesArray[g]),	item => recalculateData('RD6', callerId, userId, ...item)); // recalculateData is async
						}catch(error){
							error.simMessage = "ERROR while performing calculation during update";
							Meteor.call("logError", error, {environement: "server", trackId, callerId, userId, typeId, dataId, fieldCodes, values}, (logErrorError, logErrorResult)=>{
								console.log(error.simMessage, {error, logErrorError, logErrorResult});
							});
						}
					}
				}
			});
		}
	},
	addData: function (callerId, userId, typeId, dataId, fieldCode, value, uniqueValueFlag) {
		SimLog.path({callerId, userId, typeId, dataId, fieldCode, value, uniqueValueFlag});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(fieldCode, String);
		check(value, Match.Any);
		check(uniqueValueFlag, Match.Maybe(Boolean));

		if (!dataId) { throwError(5051, {collection: 'data.'+typeId, callId: 'e5051_17'}); }
		if (!fieldCode) { throwError(5052, {collection: 'data.'+typeId, callId: 'e5052_18'}); }

		const isDynamicField = !~dbSchema.DATA.Array.indexOf(fieldCode);

		const data = DataManager.getCollection(typeId).findOne({ _id: dataId });
			if(!data) throwError(5054, {collection: 'data.'+typeId, dataId: dataId, callId: 'e5054_19'});

		const dataType = Types.findOne({ _id: typeId });
		const types = dataType.sub;

		const splittedField = fieldCode.split(".");
		const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

		// if(Meteor.isDevelopment) console.log("add value to DATA object, context:", JSON.stringify({isDynamicField, types, data, typeId, dataType}));

		if ((isDynamicField && 'data' == "data" && !(dataType && ~types.indexOf(fieldCode)))) { // security, has the fieldCode been tempered with?
			throwError(5055, {collection: 'data.'+typeId, fieldCode: fieldCode, callId: 'e5055_20'});
		}

		const now = (new Date()).toISOString();
		const set = { mod: now, modby: userId };
		const push = {};

		const subType = Types.findOne({_id: fieldCode});

		if(subType && subType.as && types && ~types.indexOf(fieldCode)){
			// if field is a number-compatible, ensure number is a number (so that phone numbers in a text field starting as +33 or 06 don't get shortened
			if (TypeCheck.isNumber(value) && SystemFields.isNumericField(subType.as)) {
				const precision = subType.opts && subType.opts.step || SystemFields.getPrecision(subType.as);
				if(precision){
					const factor = 1/precision;
					push[fieldCode] = Math.round(parseFloat(value)*factor)/factor;
				}else{
					push[fieldCode] = parseFloat(value);
				}
			} else {
				push[fieldCode] = value;
			}
		}else{
			//ensure any number is recorded as a number
			if (TypeCheck.isNumber(value)) { // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side and underscore checks inner type, not actual content.
				push[fieldCode] = parseFloat(value);
			} else {
				push[fieldCode] = value;
			}
		}

		const updateSettings = {$set: set};
		if(_.isArray(push[fieldCode])){
			if(!data[fieldCode]){ // field does not exists, need to set the value in an array
				updateSettings.$set[fieldCode] = push[fieldCode];
			}else if(uniqueValueFlag === true){ // field exists and is should have unique value
				updateSettings.$addToSet = {$each: push};
			}else{   // field exists and unique value does not matter
				updateSettings.$push = {$each: push};
			}
		}else{
			if(!data[fieldCode]){ // field does not exists, need to set the value in an array
				updateSettings.$set[fieldCode] = [push[fieldCode]];
			}else if(uniqueValueFlag === true){ // field exists and is should have unique value
				updateSettings.$addToSet = push;
			}else{   // field exists and unique value does not matter
				updateSettings.$push = push;
			}
		}

		if(subType && !subType.nohistory){
			const history = { on: now, action: "add", by: userId, objectId: dataId };
			DottedFields.set(history, fieldCode, DottedFields.get(data, fieldCode));
			DataManager.getHistoryCollection(typeId).insert(history);
		}

		DataManager.getCollection(typeId).update({ _id: dataId }, updateSettings);

		if(isDynamicField && ~types.indexOf(fieldCode)){
			console.log("check for display value refresh");
			DisplayValueTools.updateDisplayValueIfNecessary(data._id, dataType, [fieldCode]);

			Meteor.defer(() => {
				DisplayValueTools.updateDisplayValueIfNecessary(data._id, dataType, [fieldCode]);
				try{
					_.each(calculationValueChangedRootIdIfNecessary(dataId, fieldCode), item => recalculateData('RD7', callerId, userId, ...item)); // recalculateData is async
				}catch(error){
					error.simMessage = "ERROR while performing calculation during addition of data item";
					Meteor.call("logError", error, {environement: "server", callerId, userId, typeId, dataId, fieldCode, value, uniqueValueFlag}, (logErrorError, logErrorResult)=>{
						console.log(error.simMessage, {error, logErrorError, logErrorResult});
					});
				}
			});
		}
	},
	removeData: function (callerId, userId, typeId, dataId, fieldCode, value) {
		SimLog.path({callerId, userId, typeId, dataId, fieldCode, value});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(fieldCode, String);
		check(value, Match.Any);

		if (!dataId) { throwError(5051, {collection: 'data.'+typeId, callId: 'e5051_21'}); }
		if (!fieldCode) { throwError(5052, {collection: 'data.'+typeId, callId: 'e5052_22'}); }

		const isDynamicField = !~dbSchema.DATA.Array.indexOf(fieldCode);

		const data = DataManager.getCollection(typeId).findOne({ _id: dataId });
			if(!data) throwError(5054, {collection: 'data.'+typeId, dataId: dataId, callId: 'e5054_23'});

		const dataType = Types.findOne({ _id: typeId });
		const types = dataType.sub;

		const splittedField = fieldCode.split(".");
		const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

		if ((isDynamicField && 'data' == "data" && !(dataType && ~types.indexOf(fieldCode)))) { // security, has the fieldCode been tempered with?
			throwError(5055, {collection: 'data.'+typeId, fieldCode: fieldCode, callId: 'e5055_24'});
		}

		const now = (new Date()).toISOString();
		const set = { mod: now, modby: userId };
		const pull = {};

		const subType = Types.findOne({_id: fieldCode});

		if(subType && subType.as && types && ~types.indexOf(fieldCode)){
			// if field is a number-compatible, ensure number is a number (so that phone numbers in a text field starting as +33 or 06 don't get shortened
			if (TypeCheck.isNumber(value) && SystemFields.isNumericField(subType.as)) {
				const precision = subType.opts && subType.opts.step || SystemFields.getPrecision(subType.as);
				if(precision){
					const factor = 1/precision;
					pull[fieldCode] = Math.round(parseFloat(value)*factor)/factor;
				}else{
					pull[fieldCode] = parseFloat(value);
				}
			} else {
				pull[fieldCode] = value;
			}
		}else{
			//ensure any number is recorded as a number
			if (TypeCheck.isNumber(value)) {
				pull[fieldCode] = parseFloat(value);
			} else {
				pull[fieldCode] = value;
			}
		}

		if(subType && !subType.nohistory){
			const history = { on: now, action: "del", by: userId, objectId: dataId };
			DottedFields.set(history, fieldCode, DottedFields.get(data, fieldCode));

			DataManager.getHistoryCollection(typeId).insert(history);
		}

		DataManager.getCollection(typeId).update({ _id: dataId }, { $set: set, $pull: pull });

		if(isDynamicField && ~types.indexOf(fieldCode)){
			Meteor.defer(() => {
				DisplayValueTools.updateDisplayValueIfNecessary(data._id, dataType, [fieldCode]);
				try{
					_.each(calculationValueChangedRootIdIfNecessary(dataId, fieldCode), item => recalculateData('RD8', callerId, userId, ...item)); // recalculateData is async
				}catch(error){
					error.simMessage = "ERROR while performing calculation during removal of data item";
					Meteor.call("logError", error, {environement: "server", callerId, userId, typeId, dataId, fieldCode, value}, (logErrorError, logErrorResult)=>{
						console.log(error.simMessage, {error, logErrorError, logErrorResult});
					});
				}
			});
		}
	},
}
