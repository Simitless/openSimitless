
import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import {check, Match} from '/imports/security/extendCheck.js';
import { promisify } from '/imports/tools/promisify.js';

//console.log("LOAD dataManager.js");

// import { DataManager } from '/imports/tools/dataManager/dataManager.js';
export const DataManager = {
  getMongoCollectionName: function(typeId){
    return 'data_'+typeId;
  },
  getCollection: function(typeId, {doNotCreate = false, doNotIndex = false} = {}){  // DataManager.getCollection(typeId)
    check(typeId, Match.DocumentId);
    const type = Types.findOne({_id: typeId}, {fields: {_id: 1, as: 1}});
    if(type && type.as && SystemFields.isFieldType(type.as, "object")){
      if(!DataManager.collections[typeId]){
        if(doNotCreate){
          throw new Meteor.Error("doNotCreateDataCollection", "Data Collection does not exist yet and options are set not to create the collection.", {typeId, doNotCreate});
        }else{
          console.log("CREATE IN-MEMORY DATA COLLECTION ", typeId);
          const collection = new Mongo.Collection(DataManager.getMongoCollectionName(typeId));

          if(Meteor.isClient){
            // import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
            // Meteor.call('ensureDataCollectionSetupOnServer', typeId, processErrorLoc(670));
            collection.insertAsync = promisify(collection.insert, collection);
          }

          DataManager.collections[typeId] = collection;

          if(Meteor.isServer){
            Meteor.defer(async ()=>{
              const {default: setupCollection} = await import('/imports/database/collections/tools/setup.js');
              setupCollection(DataManager.collections[typeId]);
              console.log("COLLECTION SETUP", typeId);

              if(!doNotIndex){
                // TODO const type = Types.findOne({_id: typeId}); (especially text fields, but then need to handle field type deletion)
                const dataCollection = DataManager.collections[typeId];
                dataCollection.createIndex({orgId:1});
                dataCollection.createIndex({appId:1});
                dataCollection.createIndex({typeId:1});
                dataCollection.createIndex({mod:1});
                dataCollection.createIndex({modBy:1});
                dataCollection.createIndex({on:1});
                dataCollection.createIndex({mod: -1});
                dataCollection.createIndex({mod: -1, override: 1});
                dataCollection.createIndex({override: 1});
                dataCollection.createIndex({by:1});
                dataCollection.createIndex({modby:1});
                dataCollection.createIndex({"$**": "text"});
              }
            });
          }
        }
      }
      return DataManager.collections[typeId];
    }else{
      throw new Error("Cannot create a data collection for a type that is not an object. " + typeId);
    }
  },
  getHistoryCollection: function(typeId, {doNotCreate = false, doNotIndex = false} = {}){ // DataManager.getHistoryCollection(typeId)
    check(typeId, Match.DocumentId);
    const type = Types.findOne({_id: typeId}, {fields: {_id: 1, as: 1}});
    if(type && type.as && SystemFields.isFieldType(type.as, "object")){
      if(!DataManager.historyCollections[typeId]){
        console.log("CREATE IN-MEMORY HISTORY DATA COLLECTION ", typeId);
        DataManager.historyCollections[typeId] = new Mongo.Collection('data_history_'+typeId);

        if(Meteor.isServer){
          import setupCollection from '/imports/database/collections/tools/setup.js';
          setupCollection(DataManager.historyCollections[typeId]);
        }

        if(Meteor.isServer && !doNotIndex){
          // TODO const type = Types.findOne({_id: typeId}); (especially text fields, but then need to handle field type deletion)
          const dataCollection = DataManager.historyCollections[typeId];
          dataCollection.createIndex({until:1});
          dataCollection.createIndex({by:1});
          dataCollection.createIndex({objectId:1});
          dataCollection.createIndex({typeId:1});
          dataCollection.createIndex({on:1});
          dataCollection.createIndex({action:1});
        }
      }
      return DataManager.historyCollections[typeId];
    }else{
      throw new Error("Cannot create an history data collection for a type that is not an object.", typeId);
    }
  },

  collections: {},
  historyCollections: {},
}

if(Meteor.isServer){
  import { deleteCollection } from '/imports/tools/dataManager/server/deleteCollection.js';
  DataManager.deleteCollection = deleteCollection;
}

if(Meteor.isServer || Meteor.isDevelopment){
  if(!global.DEV) global.DEV = {};
  global.DEV.DataManager = DataManager;
}

if(Meteor.isClient){
  DataManager.publications = {};
  DataManager.addPublicationRecords = function(){

  };
  DataManager.clearPublicationRecords = function(){

  }
}
