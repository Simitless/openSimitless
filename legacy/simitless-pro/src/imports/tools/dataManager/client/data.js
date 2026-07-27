import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Blaze } from 'meteor/blaze';
import { Types } from '/imports/database/collections/types.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import Users from '/imports/tools/users.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';

//console.log("LOAD data.js");
function buildMutualizedDataSubscription(publicationName){
  const MDVS = { // Data.mutualizedDisplayValueSubscription
    subscriptions: {},
    sourcesRequests: {},
    dataList: {},
    readyMarkers: {},
    typeTimers: {},

    makeSubscriptionLimited: function(typeId){
      MDVS.typeTimers[typeId] && Meteor.clearTimeout(MDVS.typeTimers[typeId]);
      MDVS.typeTimers[typeId] = Meteor.setTimeout(()=>{
        // console.log("MSB  RUN subscription", typeId);
        const allDataIds = [];
        Object.values(MDVS.sourcesRequests[typeId]).forEach((d)=>{ d && _.isArray(d) && d.forEach((a)=>{ allDataIds.push(a)}); });
        const collatedDataIds = [... new Set(allDataIds)]; // ... new Set performs a uniq value selection and also sorts the values

        if(!_.isEqual(MDVS.dataList[typeId], collatedDataIds)){ // check if actual collated data has changed from last time instead of re-runing subscription each time
          MDVS.dataList[typeId] = collatedDataIds; // keep track of last list of dataIds
          if(MDVS.subscriptions[typeId] && MDVS.subscriptions[typeId].stop) { // if it existed before, clear previous subscription
            Object.keys(MDVS.sourcesRequests[typeId]).forEach((sourceId) => {
              MDVS.readyMarkers[sourceId].set(false);
            });
            MDVS.subscriptions[typeId].stop();
            delete MDVS.subscriptions[typeId];
          }
          if(collatedDataIds && collatedDataIds.length > 0) MDVS.subscriptions[typeId] = Meteor.subscribe(publicationName, typeId, collatedDataIds); // subscribe if there is any data to subscribe to

          Tracker.autorun((computation)=>{
            // console.log("MSB  Mutualized subscription run", MDVS.subscriptions[typeId] && MDVS.subscriptions[typeId].ready());
            if(MDVS.subscriptions[typeId] && MDVS.subscriptions[typeId].ready() || !MDVS.subscriptions[typeId]){ // when ready or if there is nothing to be subscribed to
              // set all the reactive indicator to true;
              Object.keys(MDVS.sourcesRequests[typeId]).forEach((sourceId) => {
                MDVS.readyMarkers[sourceId].set(true);
              });
              computation.stop(); // stop observing once ready
            }
          });
        }
      }, 1000);
    },
    subscribe: (source, typeId, dataIds)=>{ // Data.mutualizedDisplayValueSubscription.subscribe(sourceId, typeId, dataIds)
      // console.log("MSB subscribe when ready", source, typeId, dataIds);
      const sourceId = ((typeof source == 'string') && source) || ((source instanceof Blaze.TemplateInstance) && (source['_mutualizedSources_'+typeId] || (source['_mutualizedSources_'+typeId] = '_mutlSrc_' + typeId + '_' + Random.id()))); // create or retrieve internal sourceId
      if(!MDVS.sourcesRequests[typeId]) MDVS.sourcesRequests[typeId] = {}; // if no typeId defined yet in the sourceRequests store, create it
      MDVS.sourcesRequests[typeId][sourceId] = (_.isEmpty(dataIds) && []) || (_.isArray(dataIds) && dataIds) || [dataIds]; // record the dataIds requested in sourceRequests

      Meteor.defer(()=>{// trigger the subscription at the end of the event loop
        MDVS.makeSubscriptionLimited(typeId);
        // console.log("MSB  Mutualized subscription order", typeId, MDVS.sourcesRequests[typeId][sourceId]);
      });

      MDVS.readyMarkers[sourceId] = MDVS.readyMarkers[sourceId] || new ReactiveVar(false); // prepare ready() reactive source

      const handle = {
        ready: ()=>{ return MDVS.readyMarkers[sourceId].get() },
        stop: ()=>{
          MDVS.sourcesRequests[typeId][sourceId] = null;
          Meteor.defer(()=>{// trigger the subscription at the end of the event loop
            MDVS.makeSubscriptionLimited(typeId);
            // console.log("MSB  Mutualized subscription order", typeId, MDVS.sourcesRequests[typeId][sourceId]);
          });
        },
        mutualizedDataSubscriptionId: sourceId
      };
      if(source instanceof Blaze.TemplateInstance){
        // console.log("equipying onViewDestroyed", source);
        source.view.onViewDestroyed(()=>{
          // console.log("subscription stopped through onViewDestroyed", handle);
          handle.stop();
        });
      }
      return handle;
    },
    unsubscribe: (source, typeId)=>{ // Data.mutualizedDisplayValueSubscription.unsubscribe(sourceId)
      const sourceId = ((typeof source == 'string') && source) || ((source instanceof Blaze.TemplateInstance) && (source['_mutualizedSources_'+typeId]));
      delete MDVS.sourcesRequests[typeId][sourceId];
      Meteor.defer(()=>{// trigger the subscription at the end of the event loop
        MDVS.makeSubscriptionLimited(typeId);
        // console.log("MSB  Mutualized subscription order", typeId, MDVS.sourcesRequests[typeId][sourceId]);
      });
    }
  };

  return MDVS;
}


// import { Data } from '/imports/tools/dataManager/client/data.js';
export const Data = {
  current: ()=>{
    const dataId = Router.getParam("dataId");
    const typeId = Router.getParam("typeId");
    if(dataId && typeId)
      return DataManager.getCollection(typeId).findOne({_id: dataId});
  },
  mutualizedDisplayValueSubscription: buildMutualizedDataSubscription('data.display'), // Data.mutualizedDisplayValueSubscription
  mutualizedFullDisplayValueSubscription: buildMutualizedDataSubscription('data.fullDisplay'), // Data.mutualizedDisplayValueSubscription
  displayValue: (typeId, dataId, valueOnly=false)=>{
    if(typeId && dataId){
      const data = DataManager.getCollection(typeId).findOne({_id: dataId},{fields:{displ: 1, displc: 1, modby: 1, mod: 1}});
      const displ = data && data.displ && data.displ.trim && data.displ.trim();
      if(displ){
        const value = displ && displ.length > 0 && s.prune(displ,50);
        if((valueOnly !== true)){
          if(data.displc){ // !== to avoid truthy values from trailing Blaze arguments
            return `<span style="color: ${data.displc};" title="${Users.getRepresentationName(data.modby)} ${data.mod && formatDate(data.mod, 'LLLL')}">${value}</span>`;
          }else return `<span title="${Users.getRepresentationName(data.modby)} ${data.mod && formatDate(data.mod, 'LLLL')}">${value}</span>`;
        }else{
          return value;
        }
      }
    }
  },
  displayColor: (typeId, dataId)=>{
    if(typeId && dataId){
      const data = DataManager.getCollection(typeId).findOne({_id: dataId},{fields:{displ: 1, displc: 1}});
      const displc = data && data.displc;
      if(displc){
        return displc && displc.length > 0 && displc;
      }
    }
  },
  fullPathDisplayValue: (typeId, dataId)=>{
    if(typeId && dataId){
      const type = Types.findOne({_id: typeId});
      const data = DataManager.getCollection(typeId).findOne({_id: dataId},{fields:{displ: 1, displc: 1, prts: 1}});
      const displayValue = [];
      if(data && data.prts && data.prts.length > 0 && type && type.prts && type.prts.length > 0){
        for (let i = 0; i < type.prts.length; i++) {
          if(type.prts[i] && data.prts[i]){
            const displ = parseOutHTML(Data.displayValue(type.prts[i], data.prts[i]));
            displayValue.push(s.prune(displ && displ.trim && displ.trim() || "...", 50));
          }
        }
      }
      displayValue.push(data && data.displ && data.displ.trim && data.displ.trim() || "");

      return displayValue && displayValue.length > 0 && displayValue.join(' | ');
    }
  },
  pickDisplayValue: (typeId, dataId, fullPath=false)=>{
    return fullPath? Data.fullPathDisplayValue(typeId, dataId) : Data.displayValue(typeId, dataId);
  },
  get: (typeId, dataId)=>{
    if(typeId && dataId){
      return DataManager.getCollection(typeId).findOne({ _id: dataId });
    }
  },
  getAll: (typeId, dataIds)=>{
    if(typeId && dataIds && dataIds.length > 0){
      return DataManager.getCollection(typeId).find({ _id: {$in: (_.isArray(dataIds) && dataIds) || [dataIds]} }).fetch();
    }
  },
  getParent: (type, data)=>{
    if(type && type.prts && _.isArray(type.prts) && type.prts.length > 0 && data && data.prts && _.isArray(data.prts) && data.prts.length > 0){
      return Data.get(type.prts[type.prts.length-1], data.prts[data.prts.length-1]);
    }
  },
  getParentId: (data)=>{
    if(data && data.prts && _.isArray(data.prts) && data.prts.length > 0){
      return data.prts[data.prts.length-1];
    }
  },
  getParentIdFromId: (typeId, dataId)=>{
    if(typeId && dataId){
      const data = DataManager.getCollection(typeId).findOne({ _id: dataId }, {fields: {prts: 1}});
      if(data && data.prts && _.isArray(data.prts) && data.prts.length > 0){
        return data.prts[data.prts.length-1];
      }
    }
  },
  DataManager: DataManager,
}

Template.registerHelper("Data", ()=>Data);
