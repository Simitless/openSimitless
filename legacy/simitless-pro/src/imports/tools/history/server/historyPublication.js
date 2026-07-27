import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { CollectionManager } from '/imports/tools/collectionManager.js';
import {check, Match} from '/imports/security/extendCheck.js';


Meteor.publish('history', function(collectionId, docId, fieldId, limit){
	SimLog.publish(this, {collectionId, docId, fieldId, limit});
	check(collectionId, String)
	check(docId, Match.DocumentId);
	check(fieldId, Match.Maybe(String, [String]));
	check(limit, Number);

	try{
    CollectionManager.checkEditRights(this.userId, collectionId, docId).then(()=>{
			// TODO add limits
			CollectionManager.getHistoryCollection(collectionId).then((collection)=>{
				const filters = {$and: [{$or: [{objectId: docId}, {dataId: docId}]}]};
				if(fieldId){
					const splitField = _.isArray(fieldId) ? fieldId : fieldId.split(',');
					const fieldsOptions = [];
					for (let field of splitField) {
						fieldsOptions.push({[field]: {$exists: true}});
						Locale.availableLanguages.forEach((lang)=>{
							fieldsOptions.push({['i18n.'+lang+'.'+field]: {$exists: true}});
						});
					}
					filters.$and.push({$or: fieldsOptions})
				}
				const observer = collection.find(filters, {sort: {until: -1, on: -1}, limit}).observe({
					added: (document) => {
						//console.log("OBSERVER 6 ADDED");
						this.added(collection._name, document._id, document);
					},
					changed: (newDocument, oldDocument) => {
						//console.log("OBSERVER 6 CHANGED");
						this.changed(collection._name, oldDocument._id, newDocument);
					},
					removed: (oldDocument) => {
						//console.log("OBSERVER 6 REMOVED");
						this.removed(collection._name, oldDocument._id);
					}
				});

				this.onStop(function(){
					observer.stop();
				});
			}).catch((e)=>{console.error(e);});
		}).catch((e)=>{console.error(e);});

		this.ready();
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});


// ASYNC not working in publish?
// import { Meteor } from 'meteor/meteor';
// import { CollectionManager } from '/imports/tools/collectionManager.js';
// import { callbackify } from '/imports/tools/promisify.js';
//
//
// Meteor.publish("history", async function(collectionId, docId){
// 	SimLog.publish(this, {collectionId, docId}); // called really often so it's filling logs
// 	try{
// 		check(collectionId, String)
// 		check(docId, Match.DocumentId);
// 		console.log("history1");
//   	await CollectionManager.checkEditRights(this.userId, collectionId, docId);
//
// 		console.log("history2");
// 		const cursor = await CollectionManager.getHistoryCollection(collectionId).find({$or: [{objectId: docId}, {dataId: docId}]});
// 		console.log("HISTORY CURSOR", cursor.fetch());
//     return cursor;
// 	}catch(error){
// 		error.origin = this._name;
// 		error.args = arguments;
// 		SimLog.catch(error);
// 		this.ready();
// 	}
// });
