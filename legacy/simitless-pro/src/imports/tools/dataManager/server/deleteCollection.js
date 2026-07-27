import { Meteor } from 'meteor/meteor';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { SystemRoles } from '/imports/security/systemRoles.js';

export function deleteCollection(typeId){
  check(typeId, Match.DocumentId);
  // ensure collections exist in the server memory before deleting (server, not db. No way of knowing what is in db without accessing... )
  if(!DataManager.collections[typeId]){
    DataManager.getCollection(typeId, {doNotIndex: true});
  }
  if(!DataManager.historyCollections[typeId]){
    DataManager.getHistoryCollection(typeId, {doNotIndex: true});
  }
  // SystemRoles.checkHasRight('delete', 'type', typeId, callerId, 314); // checked on caller
  // if(Meteor.isServer){
    try{
      DataManager.collections[typeId]._dropCollection();
      console.log(typeId+" type deletion done.");
    }catch(error){
      if(error.codeName == "NamespaceNotFound" && error.code == 26){
        console.log("Data Collection", typeId, "was never created. Moving on.");
      }else{
        console.log("Deleting collection error [Try 1]", {error: JSON.stringify(error), typeId});
        console.log("Repeat try deletion in a little while", typeId);
        Meteor.setTimeout(()=>{
          try{
            DataManager.collections[typeId]._dropCollection();
            console.log(typeId+" type deletion done.");
          }catch(error){
            console.warn("Deleting collection error [Try 2]", {error: JSON.stringify(error), typeId});
            console.log("Repeat try deletion in a little while (2)", typeId);
            Meteor.setTimeout(()=>{
              try{
                DataManager.collections[typeId]._dropCollection();
                console.log(typeId+" type deletion done.");
              }catch(error){
                console.error("Deleting collection error [Try 3]", {error: JSON.stringify(error), typeId});
                console.error("Giving up deleting collection...");
              }
            },1000);
          }
        },1000);
      }
    }
    try{
      DataManager.historyCollections[typeId]._dropCollection();
      console.log(typeId+" type history deletion done.");
    }catch(error){
      if(error.codeName == "NamespaceNotFound" && error.code == 26){
        console.log("Data Collection", typeId, "was never created. Moving on.");
      }else{
        console.log("Deleting collection error [Try 1]", {error: JSON.stringify(error), typeId});
        console.log("Repeat try deletion in a little while", typeId);
        Meteor.setTimeout(()=>{
          try{
          DataManager.historyCollections[typeId]._dropCollection();
          console.log(typeId+" type history deletion done.");
          }catch(error){
            console.warn("Deleting collection error [Try 2]", {error: JSON.stringify(error), typeId});
            console.log("Repeat try deletion in a little while (2)", typeId);
            Meteor.setTimeout(()=>{
              try{
                DataManager.historyCollections[typeId]._dropCollection();
                console.log(typeId+" type history deletion done.");
              }catch(error){
                console.error("Deleting collection error [Try 3]", {error: JSON.stringify(error), typeId});
                console.error("Giving up deleting collection...");
              }
            },1000);
          }
        },1000);
      }
    }
  // }
  //.rawCollection().drop(); // does not throw error when uninitialized
};
