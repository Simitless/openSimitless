// import { Types, TypesHistory } from '/imports/database/collections/types.js;
// import { Types } from '/imports/database/collections/types.js';
import { Mongo } from 'meteor/mongo';
import { SystemFields } from '/imports/tools/systemfields.js';
import { SimLog } from '/imports/tools/simlog.js';

//console.log("LOAD db/types.js");

export const Types = new Mongo.Collection('types');
export const TypesHistory = new Mongo.Collection('types_history');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [Types, TypesHistory].forEach(setupCollection);
}



Types.get = function (typeId) {
  if(typeId)
    return Types.findOne({ _id: typeId });
};

Types.getAll = function(typeIds){
  if(typeIds && _.isArray(typeIds) && typeIds.length > 0){
    SimLog.findIn(typeIds);
    return Types.find({ _id: { $in: typeIds } }, { sort: { order: 1 } });
  }
};

Types.getOfAsType = function(typeIds, typeAs){
  if(typeIds && _.isArray(typeIds) && typeIds.length > 0){
    SimLog.findIn(typeIds);
    return Types.find({ _id: { $in: typeIds }, as: typeAs }, { sort: { order: 1 } });
  }
};

Types.getSub = function(type){
  if(type && type.sub && _.isArray(type.sub)){
    SimLog.findIn(type.sub);
    return Types.find({ _id: {$in: type.sub}});
  }
};

// Types.getAllObjectsTypesFromApp = function(appId){
//   SimLog.findIn(SystemFields.getListOfObjectFields());
//   return Types.find({appId: appId, as: {$in: SystemFields.getListOfObjectFields()}});
// };

Types.getSubObjects = function(type){
  if(type && type.sub && _.isArray(type.sub)){
    SimLog.findIn(type.sub, SystemFields.getListOfObjectFields());
    return Types.find({ _id: {$in: type.sub}, as: {$in: SystemFields.getListOfObjectFields()}});
  }
};

Types.getParentId = function(type){
  if(type && type.prts && _.isArray(type.prts)){
    return type.prts[type.prts.length-1];
  }
};

Types.getParent = function(type){
  if(type && type.prts && _.isArray(type.prts)){
    return Types.findOne({ _id: type.prts[type.prts.length-1 ]});
  }
};

Types.getParentIdFromId = function(typeId){
  const type = Types.findOne(typeId, {fields: {prts: 1}});
  if(type && type.prts && _.isArray(type.prts)){
    return type.prts[type.prts.length-1 ];
  }
};

Types.getParentFromId = function(typeId){
  const type = Types.findOne(typeId, {fields: {prts: 1}});
  if(type) return Types.getParent(type);
};

function getTypesObjectsDeep(typeIds, as){
  SimLog.findIn(typeIds, as);
  return Types.find({ _id: { $in: typeIds }, as: {$in: as} }, { sort: { order: 1 } }).map(function(type){
    return (type && type.sub && _.isArray(type.sub) && type.sub.length > 0)?_.union([type], getTypesObjectsDeep(type.sub, as)) : [type];
  });
}

Types.getAllWithSubTypesObjectsDeep = function(typeIds){
  if(typeIds && _.isArray(typeIds) && typeIds.length > 0)
    return _.flatten(getTypesObjectsDeep(typeIds, SystemFields.objectFields().map((o) => {return o.code})));
};

function getTypesDeep(typeIds){
  SimLog.findIn(typeIds);
  return Types.find({ _id: { $in: typeIds } }, { sort: { order: 1 } }).map(function(type){
    return (type && type.sub && _.isArray(type.sub) && type.sub.length > 0)?_.union([type], getTypesDeep(type.sub)) : [type];
  });
}

Types.getAllWithSubTypesContentDeep = function(typeIds){
  if(typeIds && _.isArray(typeIds) && typeIds.length > 0)
    return _.flatten(getTypesDeep(typeIds));
};


if(Meteor.isClient) {
  import { Template } from 'meteor/templating';
  import { Router } from '/imports/router/';

  Types.current = function(){
    const typeId = Router.getParam("typeId");
    // Tracker.onInvalidate(() => console.trace());
    // console.log("currentType refresh");
    if(typeId)
      return Types.findOne({_id: typeId});
  };

  Types.currentId = function(){
    return Router.getParam("typeId");
  };


  Types.nameFromId = function (app, typeId) {
    const type = Types.findOne({_id: typeId});
    if (type)
      return s.prune(Locale.field(type, 'name', app), 50);
    else
      return "";
  };

  Types.namesFromIds = function (app, typeIds) {
      const types = Types.find({_id: (_.isArray(typeIds) && typeIds) || (typeIds && [typeIds]) || []});
      if (types)
        return types.map((t)=>{
          return s.prune(Locale.field(t, 'name', app), 50)
        });
      else
        return [];
  };

  Types.getIconFromId = function (typeId, separator = ' - ') { //Types.getIconFromId
    if(typeId){
      const type = Types.findOne({_id: typeId}, {fields: {as: 1}});
      if(type){
        return SystemFields.getIconName(type.as);
      }
    }
    return 'fal fa-empty';
  };

  Types.fullNameFromId = function (app, typeId, separator = ' - ') { //Types.fullNameFromId
    if(typeId){
      separator = _.isObject(separator) && ' - ' || separator; // protect against blaze passing an extra argument
      let type = {prts: [typeId]};
      let name = [];

      while(type && type.prts && type.prts.length > 0){
        type = Types.findOne({_id: type.prts[type.prts.length-1]});
        name.push(Locale.field(type, 'name', app));
      };
      return name.reverse().join(separator).trim();
    }
  };


  // Template.registerHelper("isParentdisplayValue", function(typeId){
  //   const type = Types.findOne({_id:typeId});
  //   if(type && type.prts && type.prts.length > 0){
  //     const parent = Types.findOne({_id: type.prts[type.prts.length-1]});
  //     if(parent && parent.displ){
  //       return !(parent.displ.indexOf(type._id) < 0);
  //     }
  //   }
  //   return false; // if the necessary fields are not available, this is not a display field by default
  // });

  Template.registerHelper("Types", ()=>Types);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Types = Types;
  global.DEV.TypesHistory = TypesHistory;
}
