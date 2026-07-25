import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types } from '/imports/database/collections/types.js';
import { SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publishComposite("type.details", function(typeId){
	SimLog.publish(this, {typeId});
	try{
		check(typeId, Match.DocumentId);
		SystemRoles.checkHasRight('view', 'type', typeId, this.userId, 265);

		return {
			find: function() {
				check(arguments, [Match.Any]);
				return Types.find({_id: typeId});
			},
			children: [
				{
					find: function(type) {
						check(type, Match.ObjectIncluding({_id: Match.DocumentId}));
						return Types.find({prts: type._id});
					},
				},
				{
					find: function(type) {
						check(type, Match.ObjectIncluding({_id: Match.DocumentId}));
						return SavedPerspectives.find({typeId: type._id, default: true, $or: [{by: this.userId}, {public: true}]});
					},
				},
				{
					find: function(type) {
						check(type, Match.ObjectIncluding({_id: Match.DocumentId}));
						return TransformModels.find({typeId: type._id},{limit: 1000, fields: {name: 1, typeId: 1, printable:1, pdfable:1, basicable: 1, rich: 1, name: 1}});
					},
				},
			]
		}
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publish("type.subTypes.details", function(typeId){
	SimLog.publish(this, {typeId});
	check(typeId, Match.DocumentId);
	try{
		SystemRoles.checkHasRight('view', 'type', typeId, this.userId, 266);

		return Types.find({$or: [{prts: typeId, override: {$ne: true}}, {_id: typeId}]});
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publish("type.data.filter.count", function(countId, typeId, parentId, text, ids, filter, lang){
	SimLog.publish(this, {countId, typeId, parentId, text, ids, filter, lang});
	check(countId, Match.DocumentId);
	check(typeId, Match.DocumentId);
	check(parentId,  Match.Maybe(Match.DocumentId));
	check(text, Match.Maybe(String));
	check(ids, Match.Maybe([String]));
	check(filter, Match.Maybe([Match.Maybe(Object)]));
	check(lang, Match.Maybe(String)); //TODO check that it is 2 char length         //unused for now

	try{
		SystemRoles.checkHasRight('view', 'data', typeId, this.userId, 267);

		const queryFilt = { }; //typeId: typeId, override: {$ne: true}

		if(ids && _.isArray(ids) && ids.length > 0){
			queryFilt._id = {$in: ids};
		}

		const rebuiltFilters = FilterTools.rebuildFilter(filter);
		if(rebuiltFilters){
			if(rebuiltFilters.$and) queryFilt.$and = rebuiltFilters.$and;
			else if(rebuiltFilters.$or) queryFilt.$or = rebuiltFilters.$or;
		}
		if(parentId) queryFilt.prts = parentId;

		if(text && text.length && text.length > 0){
			queryFilt.$text = {
				$search: text,
				// $language: MongoUtils.languageTextSearchCheck(lang && lang.split("-")[0]),
			};
		}

		// in case of restrictions on data visibility
		// const type = Types.findOne(typeId, {fields: {appId: 1}});
		if(!SystemRoles.hasRight('view', 'all-data', typeId, this.userId, 633) && SystemRoles.hasRight('view', 'self-data', typeId, this.userId, 390)){
			queryFilt.by = this.userId;
		}

		return new Counter(countId, DataManager.getCollection(typeId).find(queryFilt));
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publish("type.data.list", function(publicationId, typeId, parentId, text, ids, skip, limit, sort, filter, lang){
	SimLog.publish(this, {publicationId, typeId, parentId, text, ids, skip, limit, sort, filter, lang});
	check(publicationId, String);
	check(typeId, Match.DocumentId);
	check(parentId,  Match.Maybe(Match.DocumentId));
	check(text, Match.Maybe(String));
	check(ids, Match.Maybe([String]));
	check(skip, Match.Maybe(Match.Integer));
	check(limit, Match.Maybe(Match.Integer));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	check(filter, Match.Maybe([Match.Maybe(Object)])); //TODO MAYBE A SECURITY ERROR HERE AS FILTERS ARE SENT FROM CLIENT AND ONLY SPARSE CHECKING IS DONE
	check(lang, Match.Maybe(String)); //TODO check that it is 2 char length


	try{
		SystemRoles.checkHasRight('view', 'data', typeId, this.userId, 268);

		this.ready();

		//Transform function adds publicationId
	  function addPubId(doc){
	    doc[publicationId] = true;
	    return doc;
	  }

		const settings = {
			sort: FilterTools.ensureSort(sort),
			limit: limit || 5,
		};
		if(skip > 0) settings.skip = skip;

		const queryFilt = { mod: {$exists: true}, typeId: typeId, override: {$ne: true} };

		if(ids && _.isArray(ids) && ids.length > 0){
			queryFilt._id = {$in: ids};
		}

		const rebuiltFilters = FilterTools.rebuildFilter(filter);
		// console.log("REBUILT FILTERS", JSON.stringify(rebuiltFilters, null, 2));
		if(rebuiltFilters){
			if(rebuiltFilters.$and) queryFilt.$and = rebuiltFilters.$and;
			else if(rebuiltFilters.$or) queryFilt.$or = rebuiltFilters.$or;
		}
		if(parentId) queryFilt.prts = parentId;

		if(text && text.length && text.length > 0){
			queryFilt.$text = {
	      $search: text,
	      // $language: MongoUtils.languageTextSearchCheck(lang && lang.split("-")[0]),
	    };
		}

		// in case of restrictions on data view ability
		// const type = Types.findOne(typeId, {fields: {appId: 1}});
		if(!SystemRoles.hasRight('view', 'all-data', typeId, this.userId, 634) && SystemRoles.hasRight('view', 'self-data', typeId, this.userId, 391)){
			queryFilt.by = this.userId;
		}

		const collectionName = DataManager.getMongoCollectionName(typeId);
		const publication = this;

		// console.log("DATA OBSERVE", JSON.stringify({queryFilt, settings}));
		const observer = DataManager.getCollection(typeId).find(queryFilt, settings).observe({
			added: (document) => {
				// console.log("DOCUMENT ADDED", _.pick(document,'mod'))
				publication.added(collectionName, document._id, addPubId(document));
			},
			changed: (newDocument, oldDocument) => {
				publication.changed(collectionName, oldDocument._id, addPubId(newDocument));
			},
			removed: (document) => {
				publication.removed(collectionName, document._id);
			}
		});

		// observe does not seem to show new documents, let's do a dirty fix, not sure why it's not doing what it's supposed to. This might become a scaling issue but release cannot be delayed.
		// TODO investigate or re-implement... FIX IT.....
		// poll interval
		// const interval = Meteor.setInterval(()=>{
		// 	DataManager.getCollection(typeId).find(queryFilt, settings).forEach((document)=>{
		// 		this.added(collectionName, document._id, addPubId(document));
		// 	})
		// }, 15000); //force refresh every 15 seconds
	  publication.onStop(() => {
			observer.stop();
	    // Meteor.clearInterval(interval);
	  });
	}catch(error){
		console.error(JSON.stringify(error));
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});


Meteor.publish('data.tree.parents', function(typeId, dataIds, parentFieldId){
	SimLog.publish(this, {typeId, dataIds, parentFieldId}); // called really often so it's filling logs
	check(typeId, Match.DocumentId);
	check(dataIds, Match.OneOf(Match.DocumentId, [Match.DocumentId]));
	check(parentFieldId, Match.DocumentId);

	try{
		const DataCollection = DataManager.getCollection(typeId);
		const user = Meteor.users.findOne({_id: this.userId}, { fields: { _id: 1, roles: 1, roleGroup: 1}});
		const allowedIds = [];
		const climbUpTreeDataIds = (dId)=>{
			if(dId){
				if(!~allowedIds.indexOf(dId)){ // if not in the array already (avoids circular references)
					const dataRecord = DataCollection.findOne({_id: dId}, {fields: {_id: 1, [parentFieldId]: 1}});
					if(dataRecord){
						if(SystemRoles.hasRight('view', 'data', {typeId: typeId, _id: dId}, user, 451)){
							allowedIds.push(dId);
							const parentDataId = (_.isArray(dataRecord[parentFieldId]) && dataRecord[parentFieldId][0]) || dataRecord[parentFieldId];
							if(parentDataId && parentDataId.length == 17){ // has a value and is an ID in database
								// const parentData = DataCollection.findOne({_id: parentDataId}, {fields: {_id: 1}});
								climbUpTreeDataIds(parentDataId);
							}
						}
					}else{
						console.error('data.tree.parent record not found for linked parent', typeId, dataIds, parentFieldId);
					}
				}
			}
		};

		const demandedDataIds = (_.isArray(dataIds) && dataIds) || [dataIds];
		if(demandedDataIds && demandedDataIds.length > 0){
			for(let i = 0; i < demandedDataIds.length; i++) {
				climbUpTreeDataIds(demandedDataIds[i]);
			}
		}

		if(allowedIds.length > 0){
			SimLog.findIn(allowedIds);
			return DataCollection.find({_id: {$in: allowedIds}}, {fields: {displ: 1, displc: 1, typeId: 1, appId: 1, orgId: 1, mod: 1, on: 1, prts: 1, [parentFieldId]: 1, link: 1}});
			// enhance publication with a count of each children for each document
		}else{
			this.ready();
		}
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publish('data.tree.children', function(typeId, childrenDataIds, parentFieldId){
	SimLog.publish(this, {typeId, childrenDataIds, parentFieldId}); // called really often so it's filling logs
	check(typeId, Match.DocumentId);
	check(childrenDataIds, Match.OneOf(Match.DocumentId, [Match.DocumentId]));
	check(parentFieldId, Match.DocumentId);

	try{
		const DataCollection = DataManager.getCollection(typeId);
		const user = Meteor.users.findOne({_id: this.userId}, { fields: { _id: 1, roles: 1, roleGroup: 1}});
		const allowedIds = [];

		const demandedDataIds = (_.isArray(childrenDataIds) && childrenDataIds) || [childrenDataIds];
		if(demandedDataIds && demandedDataIds.length > 0){
			for(let i = 0; i < demandedDataIds.length; i++) {
				const dId = demandedDataIds[i];
				if(dId){
					if(!~allowedIds.indexOf(dId)){ // if not in the array already (avoids circular references)
						if(SystemRoles.hasRight('view', 'data', {typeId: typeId, _id: dId}, user, 451)){
							allowedIds.push(dId);
						}
					}
				}
			}
		}

		if(allowedIds.length > 0){
			SimLog.findIn(allowedIds);
			return DataCollection.find({_id: {$in: allowedIds}}, {fields: {displ: 1, displc: 1, typeId: 1, appId: 1, orgId: 1, mod: 1, on: 1, prts: 1, [parentFieldId]: 1, link: 1}});
			// enhance publication with a count of each children for each document
		}else{
			this.ready();
		}
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});


// get the display value of data items
Meteor.publish('data.display', function(typeId, dataIds){
	SimLog.publish(this, {typeId, dataIds}); // called really often so it's filling logs
	check(typeId, Match.DocumentId);
	check(dataIds, Match.OneOf(Match.DocumentId, [Match.DocumentId]));

	try{
		const dataIdsArray = (_.isArray(dataIds) && dataIds) || [dataIds];
		const allowedIds = [];
		const user = Meteor.users.findOne({_id: this.userId}, { fields: { _id: 1, roles: 1, roleGroup: 1}});
		dataIdsArray.forEach((dId)=>{
			// most of the time the hasRight check will fall back to type right check and re-query the database for the whole thread.
			// TODO make a custom check that checks the type and then just filter data records with overriden access rights ?
			if(SystemRoles.hasRight('view', 'data', {typeId: typeId, _id: dId}, user, 240)){
				allowedIds.push(dId);
			}
		});

		if(allowedIds.length > 0){
			SimLog.findIn(allowedIds);
			return DataManager.getCollection(typeId).find({_id: {$in: allowedIds}}, {fields: {displ: 1, displc: 1, typeId: 1, appId: 1, orgId: 1, mod: 1, on: 1, prts: 1}});
		}else{
			this.ready();
		}
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});

// get display value of data items and of their parents
Meteor.publishComposite("data.fullDisplay", function(typeId, dataIds){
	SimLog.publish(this, {typeId, dataIds});
	try{
		check(typeId, Match.DocumentId);
		check(dataIds, Match.OneOf(Match.DocumentId, [Match.DocumentId]));
		const dataIdsArray = (_.isArray(dataIds) && dataIds) || [dataIds];
		const allowedIds = [];
		const user = Meteor.users.findOne({_id: this.userId}, { fields: { _id: 1, roles: 1, roleGroup: 1}});
		dataIdsArray.forEach((dId)=>{
			if(SystemRoles.hasRight('view', 'data', {typeId: typeId, _id: dId}, user, 450)){
				allowedIds.push(dId);
			}
		});

		const type = Types.findOne(typeId);
		const displayFields = {fields: {displ: 1, displc: 1, typeId: 1, appId: 1, orgId: 1, mod: 1, on: 1, prts: 1}};

		const ret = {
			find: function() {
				check(arguments, [Match.Any]);
				SimLog.findIn(allowedIds);
				return DataManager.getCollection(typeId).find({_id: {$in: _.isArray(allowedIds) && allowedIds || []}}, displayFields);
			},
			children: []
		};
		let lastAdd = ret;

		for (let i = 0; i < type.prts.length; i++) {
			const parentTypeId = type.prts[i];
			lastAdd.children = [{
				find: function(data) {
					check(data, Match.ObjectIncluding({_id: Match.DocumentId}));
					return DataManager.getCollection(parentTypeId).find({_id: data.prts[data.prts.length-1]}, displayFields);
				},
			}];
			lastAdd = lastAdd.children[0];
		}
		return ret;
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});


Meteor.publishComposite("data.sibling.display", function(typeId, parentId, dataId, sequenceId){
	SimLog.publish(this, {typeId, parentId, dataId, sequenceId});
	try{
		check(typeId, Match.DocumentId);
		check(parentId, Match.Maybe(Match.DocumentId));
		check(sequenceId, Match.DocumentId);
		SystemRoles.checkHasRight('view', 'data', typeId, this.userId, 269);

		const queryFilt = {_id: dataId, typeId: typeId};
		// in case of restrictions on data creation
		const checkData = DataManager.getCollection(typeId).findOne(queryFilt, {fields: {appId: 1, typeId: 1, [sequenceId]: 1}});
		const selfCheck = !SystemRoles.hasRight('view', 'all-data', checkData.typeId, this.userId, 635) && SystemRoles.hasRight('view', 'self-data', checkData.typeId, this.userId, 392);

		if(selfCheck) queryFilt.by = this.userId;
		if(parentId) queryFilt.prts= parentId;

		return {
	    find: function() {
				check(arguments, [Match.Any]);
	      return DataManager.getCollection(typeId).find(queryFilt, {fields: {_id: 1, prts: 1, typeId: 1, [sequenceId]: 1}});
	    },
	    children: [
	      {
					//get next Data
	        find: function(data) {
						check(data, Match.ObjectIncluding({_id: Match.DocumentId}));
						const filter = {typeId: data.typeId, [sequenceId]: {$gt: data[sequenceId]}};
				    if(data.prts && data.prts.length > 0) filter.prts = data.prts[data.prts.length-1];
						if(selfCheck) filter.by = this.userId;
				    return DataManager.getCollection(data.typeId).find(filter, {fields: {typeId: 1, appId: 1, orgId: 1, prts: 1, sub: 1, linked: 1, [sequenceId]: 1, displ: 1, displc: 1}, sort: {[sequenceId]: 1}, limit: 1});
	        },
	      },
				{
					//get previous Data
					find: function(data){
						check(data, Match.ObjectIncluding({_id: Match.DocumentId}));
			      const filter = {typeId: data.typeId, [sequenceId]: {$lt: data[sequenceId]}};
			      if(data.prts && data.prts.length > 0) filter.prts = data.prts[data.prts.length-1];
						if(selfCheck) filter.by = this.userId;
			      return DataManager.getCollection(data.typeId).find(filter, {fields: {typeId: 1, appId: 1, orgId: 1, prts: 1, sub: 1, linked: 1, [sequenceId]: 1, displ: 1, displc: 1},sort: {[sequenceId]: -1}, limit: 1});
					}
				}
	    ]
	  };
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});

// get all details for a data item, including other data surrounding it such as type, saved search, user info
Meteor.publishComposite("data.details", function(typeId, dataId) {
	SimLog.publish(this, {typeId, dataId});
	try{
		check(dataId, Match.DocumentId);
		const user = Meteor.users.findOne({_id: this.userId}, { fields: { _id: 1, roles: 1, roleGroup: 1}}); // avoid querying database in each rights check in the publication

		const queryFilt = {_id: dataId};
		const data = DataManager.getCollection(typeId).findOne(queryFilt, {fields: {appId: 1, typeId: 1}});

		if(data){
			SystemRoles.checkHasRight('view', 'data', {typeId: typeId, _id: dataId}, user, 270);

			if(!SystemRoles.hasRight('view', 'all-data', data, user, 636) && SystemRoles.hasRight('view', 'self-data', data, user, 393)){ queryFilt.by = user._id; }
			const typeDetails = Types.findOne({_id: typeId}, {fields: {prts: 1, sub: 1}});
			const fields = _.object(
				[
					"appId","by","displ","displc","mod","modby","on","orgId","typeId","_id","prts","sub","link",
					... ((typeDetails.sub && typeDetails.sub.filter((fieldId)=>{ return SystemRoles.hasRight('view', 'data', fieldId, user, 433)})) || [])
				].map((f)=>{ return [f,1]})
			);

			// console.log("DATA.DETAILS", {data: DataManager.getCollection(typeId).findOne(queryFilt, {fields}), typeId, queryFilt, fields});
			return {
				find: function() {
					check(arguments, [Match.Any]);
					return DataManager.getCollection(typeId).find(queryFilt, {fields}); ////////////// TODO filter out non-visible fields
				},
				children: [
					... (typeDetails.prts && typeDetails.prts.length > 0)?
					(typeDetails.prts.map((parentObjectTypeId)=>{ // for each parent, get the record, filter the visible fields
						return {
							find: function(data) {
								check(data, Match.ObjectIncluding({_id: Match.DocumentId}));
								const recordIndex = typeDetails.prts.indexOf(parentObjectTypeId);
								// TODO include only display value and parent links for now, parent should have its own subscription, to be tested
								// const parentObjectTypeDetails = Types.findOne({_id: parentObjectTypeId}, {fields: {prts: 1, sub: 1}});
								const parentFields = _.object(
									[
										"appId","by","displ","displc","mod","modby","on","orgId","typeId","_id","prts","sub","link",
										... typeDetails.prts, typeId // TODO typeDetails.prts[recordIndex+1] || typeId might be more efficient but to be tested
										// ... ((parentObjectTypeDetails.sub && parentObjectTypeDetails.sub.filter((fieldId)=>{ return SystemRoles.hasRight('view', 'data', fieldId, user, 433)})) || [])
									].map((f)=>{ return [f,1]})
								);
								return DataManager.getCollection(parentObjectTypeId).find({_id: data.prts[recordIndex]}, {fields: parentFields});
							}
						}
					})) : [], // return null if there is no parent so that it's eliminated by compact()
					{
						find: function(data) {
							check(data, Match.ObjectIncluding({_id: Match.DocumentId}));
							return Types.find({_id: data.typeId});
						},
						children: [
							{
								find: function(mainType) {
									check(mainType, Match.ObjectIncluding({_id: Match.DocumentId}));
									SimLog.findIn((mainType.prts && mainType.prts.length > 0 && mainType.prts) || []);
									return Types.find({_id: {$in: (mainType.prts && mainType.prts.length > 0 && mainType.prts) || []}});
								},
							},
							{
								find: function(mainType) {
									check(mainType, Match.ObjectIncluding({_id: Match.DocumentId}));
									return Types.find({prts: mainType._id});
								},
							},
							{
								find: function(mainType) {
									check(mainType, Match.ObjectIncluding({_id: Match.DocumentId}));
									return SavedPerspectives.find({typeId: mainType._id, default: true, $or: [{by: user}, {public: true}]});
								},
							},
							{
								find: function(mainType) {
									check(mainType, Match.ObjectIncluding({_id: Match.DocumentId}));
									return TransformModels.find({typeId: mainType._id},{limit: 1000, fields: {name: 1, typeId: 1, printable:1, pdfable:1, basicable: 1, rich: 1, name: 1}});
								},
							},
						]
					},
					{
						find: function(data){
							check(data, Match.ObjectIncluding({_id: Match.DocumentId}));
							SimLog.findIn([data.by, data.modby]);
							return Meteor.users.find({_id: {$in: [data.by, data.modby]}}, {fields: {username: 1, "profile.name": 1}});
						}
					}
				]
			};
		}
		else console.log("data item does not exist", typeId, dataId);

	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publish("data.activeUsersOfApp", function(appId, typeId){
	SimLog.publish(this, {appId, typeId});
	check(appId, Match.DocumentId);
	check(typeId, Match.DocumentId);

	const type = Types.findOne({_id: typeId}, {fields: {as: 1}});
	try{
		if((type.as == "userselect" || type.as == "userstags") && SystemRoles.hasRight('view', 'data', typeId, this.userId, 420)){
			return SystemRoles.findUsersInRole('app-view', appId, {
				fields: {profile: 1, username: 1, ['roles.'+appId]: 1, ['roleGroup.'+appId]: 1}
			});
		}else{
			this.ready();
		}
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publish("data.activeUsersOfAppListed", function(appId, typeId, usersIds){
	SimLog.publish(this, {appId, typeId});
	check(appId, Match.DocumentId);
	check(typeId, Match.DocumentId);
	check(usersIds, [Match.DocumentId])

	const type = Types.findOne({_id: typeId}, {fields: {as: 1}});
	try{
		if((type.as == "userselect" || type.as == "userstags") && _.isArray(usersIds) && SystemRoles.hasRight('view', 'data', typeId, this.userId, 459)){
			SimLog.findIn(usersIds);
			return Meteor.users.find({_id: {$in: usersIds}}, {fields: {profile: 1, username: 1, roles: 1, roleGroup: 1}});
			// SystemRoles.findUsersInRole('app-view', appId, {
			// 	fields: {profile: 1, username: 1, ['roles.'+appId]: 1, ['roleGroup.'+appId]: 1}
			// });
		}else{
			this.ready();
		}
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});
