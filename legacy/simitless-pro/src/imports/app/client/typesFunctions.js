import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
// import { DataFunctions } from '/imports/data/input/client/ methodsData.js';
import { UpdateFunctions } from '/imports/tools/methodsUpdate.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { dbSchema } from '/imports/database/dbschema.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import { Types, TypesHistory } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD typesFunctions.js");

export const TypeFunctions = {
	createType: async function (callerId, userId, parentId, followingId, asCode, mainOptions = {}) {
		SimLog.path({callerId, userId, parentId, followingId, asCode, mainOptions});
		check(parentId, Match.Maybe(String));
		check(followingId, Match.Maybe(String));
		check(asCode, String);
		check(mainOptions, Object); // TODO better check to ensure content is allowable

		if (!parentId) {
			if (!mainOptions) throwError(5003);
			else{
				if(!mainOptions.appId) //TODO sholud we also check that it exists in DB?
					throwError(5003);
				if(!mainOptions.orgId){ //TODO should we also check that it exists in DB?
					const app = Applications.findOne({_id: mainOptions.appId}, {fields: {orgId: 1}});
					if(app){
						mainOptions.orgId = app.orgId;
					}else throwError(5003);
				}
			}
		}
		// else if (!followingId) { // there is a parent, is there a followingId?
		// }
		if (!asCode) throwError(5004);
		if (!(SystemFields.isField(asCode))){// security! Has the asCode been tempered with?
			console.error("ERROR IN asCode", asCode, callerId, userId, parentId, followingId, asCode, mainOptions);
			throwError(5005); //TODO raise alarm when in production, eventually ban IP...
		}

		let displayOrder = 0;
		let parentArray = [];

		if (parentId) {
			var parentType = Types.findOne({ _id: parentId }); //1. find parent details, if it exists
			if (parentType) { //continue if exists
				const followingType = (followingId) ? Types.findOne({ _id: followingId }) : null; //2. find order of followingType & parent, if it exist

				if (followingType) {
					displayOrder = followingType.order;
					SimLog.findIn(parentType.sub);
					Types.update({ $and: [{ _id: { $in: parentType.sub } }, { order: { $gte: displayOrder } }] }, { $inc: { order: 1 } }, { multi: true });//3. update all following sub order (+1)
					//TODO handle potential errors with a callback

				} else {
					if (parentType.sub) {
						SimLog.findIn(parentType.sub);
						const typeorders = Types.find({ _id: { $in: parentType.sub } }, { fields: { _id: true, order: true }, sort: {order: 1} }).fetch();

						if (!_.isEmpty(typeorders)) {
							displayOrder = _.max(typeorders, function (typeorder) { return typeorder.order; }).order + 1;
						}
					}
				}

				if (parentType.prts) //4. prepare parent array
					parentArray = parentType.prts.slice(0);
				parentArray.push(parentType._id);
			}else{
				parentId = null; // there's no parent, clear the ID.
			}
		} else {
			const highestOrder = Types.findOne({ appId: (parentId && parentType) ? parentType.appId : mainOptions.appId, prts: { $exists: false } }, { sort: { order: -1 } }, { fields: { order: 1 } });
			displayOrder = highestOrder ? highestOrder.order + 1 : 0;
		}

		// if (!mainOptions) var mainOptions = {}; //initialize mainOptions if there is none so that the creation does not have an error
		// load mainoptions default from type here
		const consolidatedOpts = _.extend({}, SystemFields.getDefaultSettings(asCode), mainOptions);

		const now = (new Date()).toISOString();

		//5. add new subfield
		const newType = {
			as: asCode,
			order: displayOrder,
			orgId: ((parentId) ? parentType.orgId : consolidatedOpts.orgId),
			appId: ((parentId) ? parentType.appId : consolidatedOpts.appId),
			on: now,
			by: userId,
			mod: now,
			modby: userId,
			//        quotaUse: 0,
			// units: [], //TODO not used yet
		}

		if('i18n' in consolidatedOpts){
			newType.i18n = consolidatedOpts.i18n;
		}else{
			if('name' in consolidatedOpts || 'desc' in consolidatedOpts || 'unit' in consolidatedOpts){
				const app = Applications.findOne({_id: ((parentId) ? parentType.appId : consolidatedOpts.appId)}, {fields: {lang: 1, langs: 1}});
				const lang = app && app.lang || Locale.defaultLanguage;
				if(app && lang){
					newType.i18n = {[lang]: {}};
					if ('name' in consolidatedOpts) newType.i18n[lang].name = consolidatedOpts.name;
					if ('desc' in consolidatedOpts) newType.i18n[lang].desc = consolidatedOpts.desc;
					if ('unit' in consolidatedOpts) newType.i18n[lang].unit = consolidatedOpts.unit;
				}
			}
		}

		if ('model' in consolidatedOpts) newType.model = consolidatedOpts.model;
		if ('basics' in consolidatedOpts) newType.basics = consolidatedOpts.basics;
		if ('modelOn' in consolidatedOpts){
			const modelType = Types.findOne({_id: consolidatedOpts.modelOn}, {fields: {modelUse: 1}})
			if(modelType){
				newType.modelOn = consolidatedOpts.modelOn;
				if('modelUse' in modelType && modelType.modelUse > 0)
					Types.update({_id: consolidatedOpts.modelOn}, {$inc: {modelUse: 1}});
				else
					Types.update({_id: consolidatedOpts.modelOn}, {$set: {modelUse: 1}});
			}
		}

		if ('defVal' in consolidatedOpts){
			newType.defVal = consolidatedOpts.defVal;
		}else{
			const defVal = SystemFields.getDefaultValue(asCode);
			if(typeof defVal !== "undefined" && defVal !== null) newType.defVal = defVal;
		}

		for (let field of dbSchema.TYPE.Creation){
			// if (opt in consolidatedOpts) newType[opt] = consolidatedOpts[opt];
			if(DottedFields.has(consolidatedOpts, field)){
				DottedFields.set(newType, field, DottedFields.get(consolidatedOpts, field));
			}
		}
		if (parentArray.length > 0) newType.prts = parentArray;

		const opts = SystemFields.getDefaultOptions(asCode); //load default specific options for that type
		if(opts) newType.opts = opts;

		if (parentId && !('req' in consolidatedOpts)) { //this field will be set as a "display field" by default as it is the first one, might as well make it a "required" field
			if (parentType && (!parentType.sub || (parentType.sub && parentType.sub.length <= 0))) {
				newType.req = true;
			}
		}

		// if(SystemFields.isFieldType(asCode, "object")){
		//   newType["displ"] = [];
		//   subtype['sub'] = []
		// }

		if (SystemFields.isFieldType(asCode, "link") && consolidatedOpts.link) {
			newType.link = consolidatedOpts.link;
		}

		// then insert the type options in adition to the preset default ones
		if('opts' in consolidatedOpts){
			if('opts' in newType){
				newType.opts = _.extend({}, newType.opts, consolidatedOpts.opts);
			}else{
				newType.opts = consolidatedOpts.opts;
			}
		}
		// and check for the other fields (constraints, licence, etc)
		// if ('pageSize' in consolidatedOpts) newType.pageSize = consolidatedOpts.pageSize;
		// if ('override' in consolidatedOpts) newType.override = consolidatedOpts.override;
		// if ('ro' in consolidatedOpts) newType.ro = consolidatedOpts.ro;
		// if ('hide' in consolidatedOpts) newType.hide = consolidatedOpts.hide;
		// if ('licence' in consolidatedOpts) newType.licence = consolidatedOpts.licence;
		// if ('values' in consolidatedOpts) newType.values = consolidatedOpts.values;
		// if ('defRights' in consolidatedOpts) newType.defRights = consolidatedOpts.defRights;
		// if ('defRoleGroup' in consolidatedOpts) newType.defRoleGroup = consolidatedOpts.defRoleGroup;
		// if ('roleGroups' in consolidatedOpts) newType.roleGroups = consolidatedOpts.roleGroups;

		const newId = Types.insert(newType);

		if (parentId) { //5. update parentType.subTypes array
			const addToSet = { sub: newId };
			if (parentType && (!parentType.sub || (parentType.sub && parentType.sub.length <= 0))) {
				addToSet.displ = newId;
			}
			Types.update({ _id: parentType._id }, { $addToSet: addToSet }); //TODO handle potential errors with a callback
		} else {
			await UpdateFunctions.addSetting(callerId, userId, "application", newType.appId, "datatypes", newId);
		}

		// Don't do autofields on client
		// const typeDetails = SystemFields.getFieldType(asCode);
		// //6. create autofields (only if not a model as models contain the auto fields already)
		// if (typeDetails.autofields && typeDetails.autofields.length > 0 && !consolidatedOpts.model && !mainOptions.preventAutoFields){
		// 	const setAutoField = {};
		// 	for (let autoTypeTemplate of typeDetails.autofields) {
		// 		const workedAutoType = _.clone(autoTypeTemplate);
		// 		workedAutoType.name = Locale.translate(workedAutoType.name);
		// 		const newAutoFieldId = await TypeFunctions.createType(callerId, userId, newId, null, workedAutoType.as, workedAutoType);
		// 		setAutoField["auto."+workedAutoType.auto] = newAutoFieldId;
		// 	}
		// 	if(_.keys(setAutoField).length > 0){
		// 		Types.update({_id: newId}, {$set: setAutoField});
		// 	}
		// }

		return newId;
	},
	changeTypeDisplayAs: async function (callerId, userId, typeId, asCode, linkId) { // TODO use updateSetting to maintain history
		SimLog.path({callerId, userId, typeId, asCode, linkId});
		check(typeId, Match.DocumentId);
		check(asCode, String);
		check(linkId, Match.Maybe(Match.DocumentId));

		const currentObject = Types.findOne({ _id: typeId });
		if (!currentObject) throwError(5057, {collection: 'type', objectId: typeId, callId: 'e5057_01'});

		const now = (new Date()).toISOString();

		const set = {
			mod: now,
			modby: userId,
			as: asCode,
		}

		const history = {
			objectId: typeId,
			until: now,
			by: userId,
			as: currentObject.as,
		}

		if (linkId && SystemFields.isFieldType(asCode, "link")) { // update the link as well, if needed
			history.link = currentObject.link;
			set.link = linkId;
		}


		//get types details
		const oldTypeDetails = SystemFields.getFieldType(currentObject.as);
		const newTypeDetails = SystemFields.getFieldType(asCode);


		// then insert the type options in adition to the existing default ones
		if('opts' in newTypeDetails){
			if('opts' in currentObject){
				history.opts = currentObject.opts
				set.opts = _.extend({}, currentObject.opts, newTypeDetails.opts);
			}else{
				history.opts = currentObject.opts;
				set.opts = newTypeDetails.opts;
			}
		}

		// commit updates
		TypesHistory.insert(history); //update field and history
		Types.update({ _id: typeId }, {$set: set});

		//check and update autofields
		const autoIds = _.values(currentObject.auto);
		if (oldTypeDetails.autofields && currentObject.sub && autoIds && autoIds.length > 0){
			const autofieldsDiff = (newTypeDetails.autofields) ? _.difference(_.pluck(oldTypeDetails.autofields, 'auto'), _.pluck(newTypeDetails.autofields, 'auto')) : _.pluck(oldTypeDetails.autofields, 'auto');
			// remove undel tags on previous autofields
			SimLog.findIn(autoIds, autofieldsDiff, currentObject.sub);
			Types.update({_id: { $in: autoIds }, undel: true }, { $unset: { undel: null, audio: null } }, { multi: true });
		}

		// if (newTypeDetails.autofields) {
		// 	const setAutoField = {};
		// 	for (let autoTypeTemplate of newTypeDetails.autofields) {
		// 		SimLog.findIn(currentObject.sub);
		// 		const subtype = (currentObject.sub) ? ((autoIds && autoIds.length > 0 && (Types.findOne({ _id: { $in: autoIds }, as: autoTypeTemplate.as })) || Types.findOne({ _id: { $in: currentObject.sub }, as: autoTypeTemplate.as }))) : null;
		// 		if (!subtype) {
		// 			const newAutoFieldId = await TypeFunctions.createType(callerId, userId, typeId, null, autoTypeTemplate.as, autoTypeTemplate); //TODO get newAutoFieldId and add it to parent auto.key same as creating the type (line 180)
		// 			setAutoField["auto."+autoTypeTemplate.auto] = newAutoFieldId;
		// 		}else{
		// 			if(autoTypeTemplate.undel && !subtype.undel){ // if subfield exists but is not tagged as undeletable, mark as undeletable
		// 				Types.update({ _id: subtype._id }, { $set: { undel: true } });
		// 			}
		// 		}
		// 	}
		// 	if(_.keys(setAutoField).length > 0){
		// 		Types.update({_id: typeId}, {$set: setAutoField});
		// 	}
		// }

		return true;
	},
	deleteType: async function (callerId, userId, typeId) { // should it be deleted or marked for deletion after a grace period?
		SimLog.path({callerId, userId, typeId});
		check(typeId, String);

		//find object
		const typeObject = Types.findOne({ _id: typeId });
		if (typeObject) {
			//delete all data of that type (which in turn will delete their sub-data)
			// -> no need to do that on the client stub as it delays everything and may create issue if the data collection was never accessed https://github.com/meteor/meteor/issues/3025
			// DataManager.getCollection(typeId).find({ typeId: typeId }, { fields: { _id: 1 } }).forEach(function(dataOfType){
			// 	DataFunctions.deleteData(callerId, userId, typeId, dataOfType._id);
			// });

			if (typeObject.sub) { //delete all sub-objects
				for (let i = 0; i < typeObject.sub.length; i++) {
					await TypeFunctions.deleteType(callerId, userId, typeObject.sub[i]);
				}
			}
			const linkedTypes = Types.find({link: typeObject._id}, {fields: {_id: 1}}).fetch();
			for (let linkedType of linkedTypes) { //delete all links to this type
				await TypeFunctions.deleteType(callerId, userId, linkedType._id);
			}

			if (typeObject.prts && typeObject.prts.length > 0) { //remove from parent
				Types.update({ _id: typeObject.prts[typeObject.prts.length - 1] }, { $pull: { sub: typeId, displ: typeId, direct: typeId} });
			}else{
				// if there is no parent, this is a root object, remove from application
				await UpdateFunctions.removeSetting(callerId, userId, "application", typeObject.appId, "datatypes", typeId);
			}

			// if(SystemFields.isFieldType(typeObject.as, "object")){
			// 	try{
			// 		DataManager.deleteCollection(typeId); // delete collection
			// 	}catch(error){
			// 		console.log("Deleting collection error", error.name, error.errmsg, error.code, typeId);
			// 	}
			// }
			Types.remove(typeId); //delete type
		} else{
			console.warn("deleteType typeId is not found", typeId);
		}
	},
}
