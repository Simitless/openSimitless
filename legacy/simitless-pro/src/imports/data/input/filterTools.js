import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { escapeRegExp } from '/imports/tools/escapeRegexp.js';
import sift from 'sift';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD filterTools.js");

export const FilterTools = { // import { FilterTools } from '/imports/data/input/filterTools.js';
  genDefaultColumns: function(type, embedded){
    let columns = [];
    if(type.as){
      let typeDefault = SystemFields.getDefaultColumns(type.as);
      if(typeDefault && typeDefault.length>0){
        for(let i=0; i< typeDefault.length; i++){
          if(typeDefault[i] == "sub:val"){
            if(type.sub && type.sub.length > 0){
              for(let j=0; j < type.sub.length; j++){
                const subType = Types.findOne({_id: type.sub[j], hide: {$ne: true}}, {fields: {as: 1}});
                if(subType && !SystemFields.canHaveMultipleData(subType.as)){
                  columns.push(subType._id);
                }
              }
            }else{
              columns.push('displ');
            }
          }else if(typeDefault[i] == "sub:inlinable"){
            if(type.sub && type.sub.length > 0){
              for(let j=0; j < type.sub.length; j++){
                const subType = Types.findOne({_id: type.sub[j], hide: {$ne: true}}, {fields: {as: 1}});
                if(subType && SystemFields.isInlinableObject(subType.as)){
                  columns.push(subType._id);
                }
              }
            }
          }else if(typeDefault[i] == "sub:obj"){
            if(type.sub && type.sub.length > 0){
              for(let j=0; j < type.sub.length; j++){
                const subType = Types.findOne({_id: type.sub[j], hide: {$ne: true}}, {fields: {as: 1}});
                if(subType && SystemFields.canHaveMultipleData(subType.as)){
                  columns.push(subType._id);
                }
              }
            }
          }else if(typeDefault[i] == "sub:all"){
            columns.push(...type.sub);
          }else{
            // get as-types and find sub-fields matching
            SimLog.findIn(type.sub);
            if(type.sub && type.sub.length && type.sub.length > 0){
              const subTypes = Types.find({_id: {$in: type.sub || []}, as: typeDefault[i], hide: {$ne: true}}, {fields: {_id: 1, as: 1}}).map((t)=>{ return t._id});
              if(subTypes && subTypes.length > 0){
                for (let ti = 0; ti < subTypes.length; ti++) {
                  columns.push(subTypes[ti]);
                }
              }
            }
          }
        }
      }
    }

    // add meta columns selected in options
    if(type && type.opts && type.opts.length > 0){
      columns.push(...type.opts);
    }

    // check if there is some qualifying columns, else add some kind of default
    if(!(columns && columns.length>0)){
      columns = ["displ"];
    }

    // add "parent" columns
    if(!embedded){
      if(type.prts && type.prts.length > 0){
        for (let parent of type.prts) {
          if(!~columns.indexOf(parent)) columns.push(parent);
        }
      }
    }

    SimLog.findIn(type.sub);
    const normalOrder = _.union(type.prts, ["displ"], Types.find({_id: {$in: type.sub || []}}, {fields: {order: 1}, sort: [["order",1]]}).map((t) => {return t._id;}), ["on", "by", "mod", "modby"]);
    columns.sort((a, b) => {
      return normalOrder.indexOf(a) - normalOrder.indexOf(b);
    });

    return columns;
  },
  rebuildFilter: function(filter){
    return FilterTools.rebuildFilterNode(filter, "start");
  },
  _ifEmptyBroadenEmptyVals: function(field, operator, value){ //FilterTools._ifEmptyBroadenEmptyVals(value)
    if(s.isBlank(value)){
      // const OR_operators = ['$eq','$gt','$gte','$in','$lt','$lte'];
      const AND_operators = ['$ne','$nin'];
      return {[(~AND_operators.indexOf(operator))?'$and':'$or']: [{[field]: {[operator]: ""}}, {[field]: {[operator]: null}}, {[field]: {[operator]: {$exists: false}}}]};
    }else return {[field]: {[operator]: value}};
  },
  rebuildFilterNode: function(filter, filterStep){
    if(filter && _.isArray(filter) && filter.length > 0){
      const node = _.findWhere(filter,{id: filterStep});
      if(node){
        if(node.sub && node.op =="$and"){
          const retNode = { $and: []};
          for(let i=0; i< node.sub.length; i++){
            const retIn = FilterTools.rebuildFilterNode(filter, node.sub[i])
            if(retIn)
              retNode.$and.push(retIn);
          }
          if(retNode.$and.length > 0) return retNode;
          else return null;
        }else if(node.sub && node.op =="$or"){
          const retNode = { $or: []};
          for(let i=0; i< node.sub.length; i++){
            const retIn = FilterTools.rebuildFilterNode(filter, node.sub[i])
            if(retIn)
              retNode.$or.push(retIn);
          }
          if(retNode.$or.length > 0) return retNode;
          else return null;
        }else if(s.startsWith(node.op, '$regex')){
          return {[node.type]:
            {
              "$regex": s.replaceAll(node.op.substr(6),"###", escapeRegExp(node.val)), //substr(6) eliminates ""$regex" prefix
              "$options": 'i',
            }
          };

        // }else if(node.op == '$eq'){
        //   retNode[node.type] = (TypeCheck.isNumber(node.val))? parseFloat(node.val): FilterTools._ifEmptyBroadenEmptyVals(node.val);

        }else if(s.startsWith(node.op, 'event_')){
          const actualOperator = node.op.replace('event_','');
          return FilterTools._ifEmptyBroadenEmptyVals(node.type + ((s.startsWith(actualOperator, '$gt'))? '.end' : '.start'), actualOperator, (TypeCheck.isNumber(node.val))? parseFloat(node.val): node.val);

        }else if(node.op == '$geoWithin'){
          if(Meteor.isClient) console.warn("FilterTools.rebuildFilterNode(...) should only be used on the server side for $geoWithin operations as they are not supported by the client side minimongo.")
          const coords = [];
          coords.push(...node.val); // copy
          return {
            [node.type]: {
              [node.op]: {
                $geometry: {
                  type: 'Polygon',
                  coordinates: [coords],
                  crs: {  //https://docs.mongodb.com/manual/reference/operator/query/geoWithin/#within-a-big-polygon
                    type: 'name',
                    properties: { name: 'urn:x-mongodb:crs:strictwinding:EPSG:4326' }
                  }
                }
              }
            }
          };
          // if(node.large) {   //https://docs.mongodb.com/manual/reference/operator/query/geoWithin/#within-a-big-polygon
            //   retNode[node.type][node.op]['$geometry'].
            //  console.log("LARGE SELECTION", retNode);
            // }

            ///// TODO in the case of arrays, there's more probably https://docs.mongodb.com/manual/reference/operator/query-array/
          }else{
            return FilterTools._ifEmptyBroadenEmptyVals(node.type, node.op, (TypeCheck.isNumber(node.val))? parseFloat(node.val): node.val);
          }
      }
    }
    return null;
  },
  explainConstraints: function(type){
    let expl = ""
    //constFilt
    if(type.constFilt && type.constFilt.length > 0){
      expl += "<h3>"+Locale.translate('constr_title_constaints')+"</h3>"
      expl += "<ul class='text-danger'>";
      expl += FilterTools.explainNodeConstraints(type.constFilt, "start");
      expl += "</ul>";
      expl += "<br>";
    }
    //reqFilt
    if(type.reqFilt && type.reqFilt.length > 0){
      expl += "<h3>"+Locale.translate('constr_title_requirements')+"</h3>"
      expl += "<ul class='text-info'>";
      expl += FilterTools.explainNodeConstraints(type.reqFilt, "start");
      expl += "</ul>";
      expl += "<br>";
    }
    if(type.valFilt && type.valFilt.length > 0){
      expl += "<h3>"+Locale.translate('constr_title_specific_constr')+"</h3>";
      expl += "<ul class='text-success'>";
      for(let i = 0; i< type.valFilt.length; i++){
        expl += "<li><h5>"+Locale.translate('constr_specific_such_as')+"</h5>"
        expl += "<ul>";
        expl += FilterTools.explainNodeConstraints(type.valFilt[i].constFilt, "start");
        expl += "</ul>";
        expl += "<h5>"+Locale.translate('constr_specific_others_are')+"</h5>";
        expl += "<ul>";
        expl += FilterTools.explainNodeConstraints(type.valFilt[i].reqFilt, "start");
        expl += "</ul>";
        expl += "</li>";
      }
      expl += "</ul>";
    }
    return expl;
  },
  explainNodeConstraints: function(filter, filterStep){
    if(filter){
      let expl = "<li>";
      const node = _.findWhere(filter,{id: filterStep});
      if(node){
        if(node.op == "$and")
        expl += Locale.translate('constr_all_of');
        else if(node.op == "$or")
        expl += Locale.translate('constr_either');
        else{
          const type = Types.findOne(node.type) || {as: "text", name: Locale.translate('data_constraint_deleted_type')};
          if(type){
            expl += Locale.field(type, 'name', Applications.findOne(type.appId) )+" ";
            const opObj = SystemFields.getFilterOperatorFromMongoFilter(type.as,node.op);
            expl += (opObj && opObj.operator && SystemFields.getFilterOperatorName(opObj.operator)) || node.op;
            if("val" in node){
              if(s.isBlank(node.val)){
                expl += " "+Locale.translate('constr_empty_value')+" ";
              }else{
                expl += " \'"+node.val+"\' ";
              }
            }
          }
        }
        if(node.sub && node.sub.length>0){
          expl += "<ul>";
          for(let i=0; i<node.sub.length; i++){
            expl += FilterTools.explainNodeConstraints(filter, node.sub[i]);
          }
          expl += "</ul>";
        }
        expl += "</li>";
        return expl;
      }else{
        return "<li>"+Locale.translate('constr_no_filter_defined')+"</li>"
      }
    }else{
      return "<li>"+Locale.translate('constr_no_filter_defined')+"</li>";
    }
  },
  validateUniqueness: async function(type, dataId, newValue){ //await FilterTools.validateUniqueness(type, dataId, newValue)
    const uniqueness = (type.unique && !(await FilterTools.checkValueFound(type.prts[type.prts.length-1], type._id, dataId, newValue))) || !type.unique;
    return uniqueness;
  },
	validateRequired: function(data, type){
    if(type.reqFilt && (type.reqFilt.length>0)){
      return sift(FilterTools.rebuildFilterNode(type.reqFilt, "start"))(data);
    } else return true;
	},
  validateConstraints: function(type, newValue){;
    if(type.req && (
        _.isNull(newValue)
        || _.isUndefined(newValue)
        || (
            ((_.isObject(newValue) || _.isArray(newValue)) && _.isEmpty(newValue))
        )
        || newValue === ""
        || (typeof newValue == "string" && newValue.trim() === "")
      )
    ){
      return false;
    }else if(type.constFilt && (type.constFilt.length>0)){
      return sift(FilterTools.rebuildFilterNode(type.constFilt, "start"))({[type._id]: ((SystemFields.isNumericField(type.as) && TypeCheck.isNumber(newValue))?parseFloat(newValue):newValue)});
    } else return true;
  },
  validateValueConstraints: function(data, type, value){
		if(type.valFilt && (type.valFilt.length>0)){
      for(let i = 0; i< type.valFilt.length; i++){
        if(type.valFilt[i].reqFilt && (type.valFilt[i].reqFilt.length>0)){
          if(sift(FilterTools.rebuildFilterNode(type.valFilt[i].reqFilt, "start"))(data)){
            if(!(sift(FilterTools.rebuildFilterNode(type.valFilt[i].constFilt, "start"))({[type._id]: ((SystemFields.isNumericField(type.as) && TypeCheck.isNumber(value))?parseFloat(value):value)}))){
              return false;
            }
          }
        }
      }
		}
    return true;
	},

  // shortcuts for templates
  isAvailable: function(parent, type){
    if(parent && type)
      return FilterTools.validateRequired(parent, type);
  },
  isValueAvailable: function(parent, type, value){
    if(parent && type){
      return FilterTools.validateConstraints(type, value) && FilterTools.validateValueConstraints(parent, type, value);
    }else{
      return true; // no constraints to apply, no reason to forbid
    }
  },
  isValueAvailableEventDisabled: function(parent, type, value, event){
    // console.log("isValueAvailableEventDisabled", {parent, type, value, event, validConst: FilterTools.validateConstraints(type, value), valueConst: FilterTools.validateValueConstraints(parent, type, value)});
    if(type && FilterTools.validateConstraints(type, value) && FilterTools.validateValueConstraints(parent, type, value))
      return event;
    else return "disabled";
  },
  _ensureSortWord: function(value){
    return ((value === 1 || value === 'asc') && 'asc') || ((value === -1|| value === 'desc') && 'desc') || 'desc';
  },
  defaultSortFilter: [['mod', 'desc']],
  ensureSort: function(sort){
    if(_.isArray(sort)){
      if(sort && sort.length > 0){
        return sort.map((s)=>{
          return [s[0], FilterTools._ensureSortWord(s[1])]; // translate 1, -1 to 'asc', 'desc' as otherwise it creates issues with the observe system when skip is 0 on ISO dates;
        });
      }else{
        return FilterTools.defaultSortFilter;
      }
    }else if(_.isObject(sort)){
      if(_.keys(sort).length > 0){
        for (let key in sort) {
          if(sort.hasOwnProperty(key)){
            sort.key == FilterTools._ensureSortWord(sort.key);
          }
        }
        return sort;
      }else{
        return FilterTools.defaultSortFilter;
      }
    }else{
      return FilterTools.defaultSortFilter;
    }

  },

  // defaults
  DEFAULTPAGE: { //FilterTools.DEFAULTPAGE
    SIZE: 10,
    MIN: 0,
    MAX: 5000,
  },
}

if(Meteor.isServer){
  // not cached version
  FilterTools.checkValueFound = async function(typeId, fieldId, objectId, value){ // return true if the value is found in db (except by the objectId that is excluded) otherwise false
    const objectFound = DataManager.getCollection(typeId).findOne({_id: {$ne: objectId}, [fieldId]: value}, {fields: {_id: 1}});
    // console.log("OBJECT FOUND", objectFound, !!objectFound);
    return !!objectFound; // DB returns object (truthy) or null (falsy) if not found
  };

  Meteor.methods({
    checkValueFound: async function (typeId, fieldId, objectId, value) {
      SimLog.path({typeId, fieldId, objectId, value});
      check(typeId, Match.DocumentId);
      check(fieldId, Match.DocumentId);
      check(objectId, Match.Maybe(Match.DocumentId));
      check(value, Match.Maybe(Match.Any)); // only for strings fields for now //TODO make it for objects?
      SystemRoles.checkHasRight('view', 'data', typeId, Meteor.user(), 344);

      return await FilterTools.checkValueFound(typeId, fieldId, objectId, value);
    },
  });
}

if(Meteor.isClient){
  const cache = {};
  FilterTools.checkValueFound = async function(typeId, fieldId, objectId, value){ // cache value for a few seconds on client as it is an expensive check and templates tend to refresh in helpers and query again
    const timeNow = new Date().getTime();
    const hash = `${typeId}${fieldId}${objectId}${value}`;
    const cached = cache[hash];
    if(cached && cached.expiry < timeNow){
      return cached.value;
    }else{
      const isFound = await Meteor.callAsync('checkValueFound', typeId, fieldId, objectId, value);
      cache[hash] = {
        value: isFound,
        expiry:timeNow+20000 // 20s cache
      };

      return isFound;
    }
  }


  Template.registerHelper("FilterTools", () => FilterTools);
}
