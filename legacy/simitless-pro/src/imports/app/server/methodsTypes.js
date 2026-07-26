import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { DataFunctions } from '/imports/data/input/server/methodsData.js';
import { UpdateFunctions } from '/imports/tools/methodsUpdate.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types, TypesHistory } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { DataMigration } from '/imports/data/input/dataMigration.js';
import { dbSchema } from '/imports/database/dbschema.js';
import { SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';


function setLinkBack(linkTo, fromId){ // defer to after the caller is processed
	//link back in case it's a link
	Meteor.defer(()=>{
		const linkedType = Types.findOne({_id: linkTo}, {fields: {linked: 1}});
		if(linkedType){
			// if(Meteor.isDevelopment) console.log("CREATE BACKLINK TYPE", fieldCode, linkedType);
			if(linkedType.linked){
				Types.update({_id: linkTo}, {$addToSet: {linked: fromId}});
			}else{
				Types.update({_id: linkTo}, {$set: {linked: [fromId]}});
			}
		}else{
			console.warn("linking to type that could not be found to link back", linkTo, fromId);
		}
	});
};

function unsetLinkBack(fromId){ // do immediately
	//remove link back
	const linkedType = Types.findOne({linked: fromId}, {fields: {_id: 1}});
	if(linkedType && linkedType._id){
		Types.update({_id: linkedType._id}, {$pull: {linked: fromId}});
	}
};



// export const
export const TypeFunctions = {
	createType: async function (callerId, userId, parentId, followingId, asCode, mainOptions = {}) {
		// const mainOptions = args[0] || {};
		SimLog.path({callerId, userId, parentId, followingId, asCode, mainOptions});
		check(parentId, Match.Maybe(String));
		check(followingId, Match.Maybe(String));
		check(asCode, String);
		check(mainOptions, Object); // TODO better check to ensure content is allowable

		if (!parentId) {
			if (!mainOptions){
				console.log("ERROR 5003 - 1");
				throwError(5003)
			}else{
				if(!mainOptions.appId){ //TODO sholud we also check that it exists in DB?
					console.log("ERROR 5003 - 2");
					throwError(5003);
				}
				if(!mainOptions.orgId){ //TODO should we also check that it exists in DB?
					const app = Applications.findOne({_id: mainOptions.appId}, {fields: {orgId: 1}});
					if(app){
						mainOptions.orgId = app.orgId;
					}else {
						console.log("ERROR 5003 - 3");
						throwError(5003);
					}
				}
			}
		}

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
		// load mainoptions defaults from type here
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

		if (SystemFields.isFieldType(asCode, "link") && newType.link) {
			setLinkBack(newType.link, newId);
		}


		if (parentId) { //5. update parentType.subTypes array
			const addToSet = { sub: newId };
			if (parentType && (!parentType.sub || (parentType.sub && parentType.sub.length <= 0))) {
				addToSet.displ = newId;
			}
			Types.update({ _id: parentType._id }, { $addToSet: addToSet }); //TODO handle potential errors with a callback
		} else {
			await UpdateFunctions.addSetting(callerId, userId, "application", newType.appId, "datatypes", newId);
		}


		const typeDetails = SystemFields.getFieldType(asCode);
		//6. create autofields (only if not a model as models contain the auto fields already)
		if (typeDetails.autofields && typeDetails.autofields.length > 0 && !mainOptions.preventAutoFields){
			const setAutoField = {};
			for (let autoTypeTemplate of typeDetails.autofields) {
				const workedAutoType = {};
				if(autoTypeTemplate.req) workedAutoType.undel = true;
				if(autoTypeTemplate.hasOwnProperty('defVal')) workedAutoType.defVal = autoTypeTemplate.defVal;
				workedAutoType.name = Locale.translate(autoTypeTemplate.name);
				if(autoTypeTemplate.as == 'link'){
					workedAutoType.link = newId; // if link, link to itself, the only thing we know actually exists
				}
				const newAutoFieldId = await TypeFunctions.createType(callerId, userId, newId, null, (_.isArray(autoTypeTemplate.as))? autoTypeTemplate.as[0]:autoTypeTemplate.as, workedAutoType);
				setAutoField["auto."+autoTypeTemplate.auto] = newAutoFieldId;
			}
			if(_.keys(setAutoField).length > 0){
				Types.update({_id: newId}, {$set: setAutoField});
			}
		}

		//7. set default values for the new field
		if(parentId && parentType){
			if(typeDetails.newFieldInit && _.isFunction(typeDetails.newFieldInit)){
				typeDetails.newFieldInit(parentType, newId);
			}else if (!newType.calc && !newType.initcalc && newType.hasOwnProperty('defVal')) {
				DataManager.getCollection(parentType._id).update({typeId: parentType._id}, {$set: {[newId]: (typeDetails && typeDetails.defValueInit)? await typeDetails.defValueInit(newType.defVal) : newType.defVal}}, {multi: true});
			}
		}
		return newId;
	},
	changeTypeDisplayAs: async function (callerId, userId, typeId, asCode, linkId) { // TODO use updateSetting to maintain history
		SimLog.path({callerId, userId, typeId, asCode, linkId});
		check(typeId, Match.DocumentId);
		check(asCode, String);
		check(linkId, Match.Maybe(Match.DocumentId));

		const currentObject = Types.findOne({ _id: typeId });
		if (!currentObject) throwError(5057, {collection: 'type', objectId: typeId, callId: 'e5057_02'});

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

			unsetLinkBack(typeId);
			if (linkId) {
				setLinkBack(linkId, typeId);
			}
		}


		//get types details
		const oldTypeDetails = SystemFields.getFieldType(currentObject.as);
		const newTypeDetails = SystemFields.getFieldType(asCode);

		//add processing indicator if there is any data to migrate
		if(SystemFields.canHaveCalculableValue(currentObject.as) && DataMigration.isMigration(currentObject.as, asCode)){
			const parentTypeId = currentObject.prts[currentObject.prts.length-1];
			const numData = (Types.findOne({_id: parentTypeId}, {fields: {quotaUse: 1}}) || {}).quotaUse;
			if(numData >  0){
				// set the processing indicator value
				set.processing = {
					on: now,
					by: userId,
					progress: 0,
					numItems: numData,
				};
			}

			// migrate default value as well if there's one
			if(currentObject.defVal){
				set.defVal = (await DataMigration.getConverter(currentObject.as, asCode)).fn(currentObject.defVal);
			}
		}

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
		// console.log("new autofields", newTypeDetails);
		const autoIds = _.values(currentObject.auto);
		if (oldTypeDetails.autofields && currentObject.sub && autoIds && autoIds.length > 0){
			const autofieldsDiff = (newTypeDetails.autofields) ? _.difference(_.pluck(oldTypeDetails.autofields, 'auto'), _.pluck(newTypeDetails.autofields, 'auto')) : _.pluck(oldTypeDetails.autofields, 'auto');
			// remove undel tags on previous autofields
			SimLog.findIn(autoIds, autofieldsDiff, currentObject.sub);
			Types.update({_id: { $in: autoIds }, undel: true }, { $unset: { undel: null } }, { multi: true }); //audio: null ?
		}

		if (newTypeDetails.autofields) {
			const setAutoField = {};
			for (let autoTypeTemplate of newTypeDetails.autofields) {
				SimLog.findIn(currentObject.sub);
				const subtype = currentObject.sub &&currentObject.sub.length > 0 &&
					(
							(autoIds && autoIds.length > 0 &&  (Types.findOne({ _id: { $in: autoIds }, as: (_.isArray(autoTypeTemplate.as))? {$in: autoTypeTemplate.as}: autoTypeTemplate.as }, {fields: {_id: 1, undel: 1}})))
							||
							(Types.findOne({ _id: { $in: currentObject.sub }, as: (_.isArray(autoTypeTemplate.as))? {$in: autoTypeTemplate.as}: autoTypeTemplate.as }, {fields: {_id: 1, undel: 1}}))
					)
					|| null;
				// console.log("subTypeFound", {autoTypeTemplate, subtype});
				if (!subtype) {
					const typeOptions = {};
					if(autoTypeTemplate.req) typeOptions.undel = true;
					if(autoTypeTemplate.hasOwnProperty('defVal')) typeOptions.defVal = autoTypeTemplate.defVal;
					typeOptions.name = Locale.translate(autoTypeTemplate.name);
					if(autoTypeTemplate.as == 'link') typeOptions.link = typeId; // if link, link to itself, the only thing we know actually exists at this point

					const newAutoFieldId = await TypeFunctions.createType(callerId, userId, typeId, null, (_.isArray(autoTypeTemplate.as))? autoTypeTemplate.as[0]:autoTypeTemplate.as, typeOptions); //get newAutoFieldId and add it to parent auto.key same as creating the type (line 180)
					setAutoField["auto."+autoTypeTemplate.auto] = newAutoFieldId;
				}else{
					if(autoTypeTemplate.req && !subtype.undel){ // if subfield exists but is not tagged as required, mark as undeletable
						Types.update({ _id: subtype._id }, { $set: { undel: true } });
					}
					setAutoField["auto."+autoTypeTemplate.auto] = subtype._id;
				}
			}
			if(_.keys(setAutoField).length > 0){
				Types.update({_id: typeId}, {$set: setAutoField});
			}
		}

		// only if there is data to migrate
		const parentTypeId = currentObject && currentObject.prts && currentObject.prts.length > 0 &&  currentObject.prts[currentObject.prts.length-1];
		if(parentTypeId){
			if(linkId && linkId != currentObject.link && SystemFields.isFieldType(asCode, "link")){ // in case the link field type changed, erase previous links, then no need to migrate data
				Meteor.defer(() => {
					DataManager.getCollection(parentTypeId).update({typeId: parentTypeId, $and: [{[typeId]: {$exists: true}}, {[typeId]: {$ne: null}}]}, {$set: {[typeId]: null}}); // reset to null all linked fields
					Types.update({ _id: typeId }, {$unset: {processing: null}});
				});
			}else{
				// const numData = DataManager.getCollection(parentTypeId).find({typeId: parentTypeId, $and: [{[typeId]: {$exists: true}}, {[typeId]: {$ne: null}}]}).count(); // avoid count, get estimate from type record?
				const numData = (Types.findOne({_id: parentTypeId}, {fields: {quotaUse: 1}}) || {}).quotaUse;
				if(numData > 0 && SystemFields.canHaveCalculableValue(currentObject.as) && DataMigration.isMigration(currentObject.as, asCode)){
					//unblock to return function
					Meteor.defer(async () => {
						SimLog.debug("MIGRATE DATA", parentTypeId, typeId);
						try{
							let count = 0;
							const step = numData/100;

							// prepare converter
							const converter = await DataMigration.getConverter(currentObject.as, asCode);
							const params = _.compactObject({
								orgId: (!!~converter.args.indexOf('orgId'))? currentObject.orgId: null,
								typeId: (!!~converter.args.indexOf('typeId'))? parentTypeId: null,
							});

							//migrate data
							DataManager.getCollection(parentTypeId).find({typeId: parentTypeId, $and: [{[typeId]: {$exists: true}}, {[typeId]: {$ne: null}}]}, {fields: {_id: 1, typeId: 1, [typeId]: 1}}).forEach((d) => {
								const value = d[typeId];
								if(!(_.isNull(value) || _.isUndefined(value))){
									try{
										DataManager.getCollection(d.typeId).update({_id: d._id},{$set: {[typeId]: converter.fn(value, params)}});
									}catch(error){
										error.origin = "migration in methodsTypes.js";
										SimLog.catch(error);
									}
								}

								count++;
								SimLog.debug("MIGRATE COUNT", count);
								if((count % step) == 0){
									Types.update({ _id: typeId }, {$set: {"processing.progress": (count / numData * 100)}});
									SimLog.debug("MIGRATE DATA PROGRESS", count / numData * 100);
								}
							});
						}catch(error){
							error.origin = "defered data migration in methodsTypes.js";
							SimLog.catch(error);
						}
						//unset processing
						Types.update({ _id: typeId }, {$unset: {processing: null}});
					});
				}else{
					Meteor.defer(() => {
						Types.update({ _id: typeId }, {$unset: {processing: null}});
					});
				}
			}
		}
		// else{
		// 	Types.update({ _id: typeId }, {$unset: {processing: null}});
		// }

		return true;
	},
	changeAutoField: function(callerId, userId, typeId, autoCode, autoId){
		SimLog.path({callerId, userId, typeId, autoCode, autoId});
		check(typeId, Match.DocumentId);
		check(autoCode, String);
		check(autoId,  Match.Maybe(Match.DocumentId));

		const typeObject = Types.findOne({ _id: typeId }, {fields: {_id: 1, as: 1, auto: 1}});
		if(typeObject && SystemFields.isFieldType(typeObject.as, 'object')){
			if(typeObject.auto && typeObject.auto[autoCode] && typeObject.auto[autoCode].length == 17){ // if autocode is id, remove undel before changing it in parent type
				Types.update({_id: typeObject.auto[autoCode]}, {$unset: {undel: null}});
			}

			const linkType = autoId && Types.findOne({ _id: autoId, prts: typeId }, {fields: {_id: 1}});
			if(linkType){ // set auto
				Types.update({ _id: typeId }, {$set: {['auto.'+autoCode]: autoId}});
				Types.update({_id: autoId}, {$set: {undel: true}});
			}else{ // unset auto
				Types.update({ _id: typeId }, {$unset: {['auto.'+autoCode]: null}});
			}
		}
	},
	deleteType: async function (callerId, userId, typeId) { // should it be deleted or marked for deletion after a grace period?
		SimLog.path({callerId, userId, typeId});
		check(typeId, Match.DocumentId);

		//find object
		const typeObject = Types.findOne({ _id: typeId });
		if (typeObject) {
			//delete all data of that type (which in turn will delete their sub-data)
			if(SystemFields.isFieldType(typeObject.as, 'object')){
				DataManager.getCollection(typeId).find({ typeId: typeId }, { fields: { _id: 1 } }).forEach(function(dataOfType){
					Meteor.defer(()=>{
						DataFunctions.deleteData(callerId, userId, typeId, dataOfType._id);
					});
				});


				//remove data values of that type,
				// on server side as most likely data is not on client anyway and we need syncroneous method calls to unset after set null.
				if(typeObject.prts && typeObject.prts.length > 0){
					const valueFilter = {[typeObject._id]: {$exists: true}};
					//update the data first so that other triggers are recalculated and date updated
					const dataToUpdate = DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).find(valueFilter, {fields: {_id: 1, typeId: 1}}).fetch();
					for (let i = 0; i < dataToUpdate.length; i++) {
						const dataValue = dataToUpdate[i];
						if(DataManager.getCollection(dataValue.typeId).findOne(dataValue._id)){ // only if records still exists
							try{
									await DataFunctions.updateData("DFUD1", callerId, userId, dataValue.typeId, dataValue._id, typeObject._id, null);
							}catch(error){
								console.log("Data "+ dataValue._id + "of type" + dataValue.typeId + "cannot seem to be updatable (while deleting children record).");
							}
						}
					}
					//then unset the data to remove it in db
					DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).update(valueFilter, {$unset: {[typeObject._id]: null}}, {multi: true}); // unset data fields
				}

			}
			//TODO Also, remove from calculations and workflows and trigger message if it may create any inconsistencies in dependent structures
			if (typeObject.sub) { //delete all sub-objects
				for (let i = 0; i < typeObject.sub.length; i++) {
					await TypeFunctions.deleteType(callerId, userId, typeObject.sub[i]);
				}

				// TODO remove collection from DB as well
			}

			const linkedTypes = Types.find({link: typeObject._id}, {fields: {_id: 1}}).fetch();
			for (let linkedType of linkedTypes) { //delete all links to this type
				await TypeFunctions.deleteType(callerId, userId, linkedType._id);
			}

			// clear out linkback
			if (SystemFields.isFieldType(typeObject.as, "link")) {
					unsetLinkBack(typeObject._id);
			}


			if (typeObject.prts && typeObject.prts.length > 0) { //remove from parent
				const actions = { $pull: { sub: typeId, displ: typeId, direct: typeId } };
				const parentType = Types.get(typeObject.prts[typeObject.prts.length - 1]);

				if(parentType.displc == typeId) actions['$unset'] = {displc: typeId};
				Types.update({ _id: parentType._id }, actions);

				const displcChanged = parentType.displc == typeId;
				const displChanged = !!~parentType.displ.indexOf(typeId)
				if(displcChanged || displChanged){
					import('/imports/data/input/server/updateDisplayValue.js').then(({ DisplayValueTools })=>{
						DataManager.getCollection(parentType._id).find({typeId: parentType._id},{fields: {_id: 1}}).forEach((d) =>{
							if(displChanged) DisplayValueTools.updateDisplayValue(d._id, parentType._id);
							if(displcChanged) DisplayValueTools.updateDisplayColor(d._id, parentType._id);
						});
					});
				}
			}else{
				// if there is no parent, this is a root object, remove from application
				await UpdateFunctions.removeSetting(callerId, userId, "application", typeObject.appId, "datatypes", typeId);
			}


			if(SystemFields.isFieldType(typeObject.as, "object")){
				// delete saved search if there are any
				SavedPerspectives.remove({typeId: typeId});

				DataManager.deleteCollection(typeId); // delete collection
			}
			Types.remove(typeId); //delete type
		} else{
			console.warn("deleteType typeId is not found", typeId);
		}
	},
}

Meteor.methods({
	createType: async function (parentId, followingId, asCode, mainOptions) {
		SimLog.path({parentId, followingId, asCode, mainOptions});
		check(parentId, Match.Maybe(String));
		check(followingId, Match.Maybe(String));
		check(asCode, String);
		check(mainOptions, Object); // TODO better check to ensure content is allowable

		// check if the user can create a type in this app (if the appId comes from parentType, this is checked later)
		if (!parentId)
			SystemRoles.checkHasRight('create', 'type', mainOptions.appId, Meteor.user(), 358);
		else{
			var parentType = Types.findOne({ _id: parentId }); //1. find parent details, if it exists
			if (parentType) { //continue if exists
				SystemRoles.checkHasRight('create', 'type', parentType.appId, Meteor.user(), 359); // check if the user can create a type in this app
			}
		}

		// console.log("CALL CREATE TYPE", {user1: Meteor.userId(), user2: Meteor.userId(), parentId, followingId, asCode, mainOptions});
		return await TypeFunctions.createType(Meteor.userId(), Meteor.userId(), parentId, followingId, asCode, mainOptions);
	},
	changeTypeDisplayAs: async function (typeId, asCode, linkId) {
		SimLog.path({typeId, asCode, linkId});
		check(typeId, Match.DocumentId);
		check(asCode, String);
		check(linkId, Match.Maybe(Match.DocumentId));
		SystemRoles.checkHasRight('edit', 'type', typeId, Meteor.user(), 360);

		return await TypeFunctions.changeTypeDisplayAs(Meteor.userId(), Meteor.userId(), typeId, asCode, linkId);
	},
	changeAutoField: async function (typeId, autoCode, autoId) {
		SimLog.path({typeId, autoCode, autoId});
		check(typeId, Match.DocumentId);
		check(autoCode, String);
		check(autoId,  Match.Maybe(Match.DocumentId));
		SystemRoles.checkHasRight('edit', 'type', typeId, Meteor.user(), 452);

		return await TypeFunctions.changeAutoField(Meteor.userId(), Meteor.userId(), typeId, autoCode, autoId);
	},
	deleteType: async function (typeId) { // should it be deleted or marked for deletion after a grace period?
		SimLog.path({typeId});
		check(typeId, String);
		SystemRoles.checkHasRight('delete', 'type', typeId, Meteor.user(), 361);

		return await TypeFunctions.deleteType(Meteor.userId(), Meteor.userId(), typeId);
	}
});
