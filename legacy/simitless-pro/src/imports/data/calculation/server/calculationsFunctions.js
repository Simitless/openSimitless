import { SimLog } from '/imports/tools/simlog.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { inventory, inventoryCategories } from '../calculationInventory.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import sentiment from 'sentiment';
import {sentiment as sentimentFR} from 'sentiment-french';
import moment from 'moment';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { HTTP } from 'meteor/http';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import { CalculationHistory } from '/imports/database/collections/calcHistory.js';

// TODO add more statistics calculations: https://www.npmjs.com/package/simple-statistics
// TODO and more use with graphs for future reference http://bl.ocks.org/tmcw/3931800, http://bl.ocks.org/tmcw/4969184

export function parseInput(...args){
  return _.flatten(args).map((value)=>{
    if(TypeCheck.isNumber(value))
      return parseFloat(value);
    else if(TypeCheck.isDate(value) || TypeCheck.isDateTime(value))
      return value; //TODO check if it's actually ISO date (ISO dates can be sorted alphabeticaly), avoid new Date() as it returns ms since epoch and is difficult to parse later
    else
      return value;
  });
}

function saveAndReturn(calcId, count, type, data, funct, warn, value){
  if(warn && Meteor.isDevelopment){ if(warn && _.isArray(warn)) console.warn(...warn); else console.warn(warn); };
  const step = {stepId: funct.id, op: funct.op, value: value || undefined, count, typeId: type._id, dataId: data._id};
  if(warn) step.warn = warn;
  CalculationHistory.update({_id: calcId}, {$push: {steps: step}});
  if(Meteor.isDevelopment || global.showCalcSaveAndReturn) console.log("SAVE AND RETURN", {calcId, count, funct, warn, value, fnDef: CalcFunctions.getFunctionDetails(funct.op)});
  return value;
}


export const CalcFunctions = {  // import { CalcFunctions } from '/imports/data/calculation/calculationsFunctions.js';
  inventory,
  inventoryCategories,
  getFunctionDetails(key){
    return _.findWhere(CalcFunctions.inventory, {key:key});
  },
  async evaluate(counter, calcId, type, data, funct){
    // console.log("evaluate",  JSON.stringify({counter, calcId, type, data, funct}, null, '  '));
    if(counter > 10000){
      CalculationHistory.update({_id: calcId}, {$set: {maxOpReached: true}});
      throw new Meteor.Error("Max number of calculation operation reached. Infinite loop ?", type._id); return;
    }else{
      SimLog.debug("CALCULATION evaluation", counter, calcId, type._id, data, funct);
      if(type && (type.calc || type.initcalc || type.manualcalc) && data && funct){
        if(funct.op =="backlinks"){
          const subFunct = _.findWhere(type.formula, {id: funct.elem[0]});

          // console.log("DEBUG BACKLINKS", {dataLink: data && data.link, data, functTypeId: funct.typeId, linkedTypeIdData: data && data.link && data.link[funct.typeId], isArrayDataLink:  _.isArray( data && data.link && data.link[funct.typeId])});
          if(data && data.link && !_.isEmpty(data.link[funct.typeId]) && _.isArray(data.link[funct.typeId])){
            // console.log("GET PARENTS TYPE BACKLINKS");
            const linkedType = Types.getParent(Types.get(funct.typeId));
            // console.warn("EVALUATE BACKLINKS",  JSON.stringify({counter, calcId, data, funct, type, linkedType}, null, '  '));

            SimLog.findIn(data.link[funct.typeId]);
            // console.log("FOUND RECORDS",  JSON.stringify(DataManager.getCollection(linkedType._id).find({_id: {$in: _.ensureArray(data.link[funct.typeId])}}).fetch(), null, '  '));
            return saveAndReturn(calcId, counter, type, data, funct, null, await Promise.all(DataManager.getCollection(linkedType._id).find({_id: {$in: _.ensureArray(data.link[funct.typeId])}}).map(async function(d){
              // console.log("FOUND BACKLINK",  JSON.stringify({subFunct, linkedTypeId: linkedType._id, dataVal: data.link[funct.typeId], dataItems: d}, null, '  '));
              return await CalcFunctions.evaluate(counter + 1, calcId, type, d, subFunct);
            })));
          }else {
            if(Meteor.isDevelopment) console.log("A calculation seems to have encountered some data without content in backlinked objects.",  JSON.stringify({counter, data, funct, type})); // null, '  '
            return saveAndReturn(calcId, counter, type, data, funct, null, []);
          }
        }else if(funct.op =="parent"){
          const subFunct = _.findWhere(type.formula, {id: funct.elem[0]});
          if(data && data.prts && data.prts[data.prts.length-1]){
            // console.log("EVALUATE PARENTS", type, data, funct);
            return saveAndReturn(calcId, counter, type, data, funct, null,
              await CalcFunctions.evaluate(counter + 1, calcId, type, DataManager.getCollection(funct.typeId).findOne({_id: data.prts[data.prts.length-1]}), subFunct)
            );
          }else {
            if(Meteor.isDevelopment)
            console.warn("A calculation seems to have encountered some data without content in parent objects.");
            return saveAndReturn(calcId, counter, type, data, funct, null, []);
          }
        }else if(funct.op =="objects"){
          const subFunct = _.findWhere(type.formula, {id: funct.elem[0]});
          if(data && !_.isEmpty(data[funct.typeId]) && _.isArray(data[funct.typeId])){
            SimLog.findIn(data[funct.typeId]);

            // console.log("GET OBJECT", {funct, data});
            // const objectFunctTypeDef = Types.findOne(funct.typeId);
            // get the actual object _id if this is a link otherwise, assume it was an object already
            // const objectTypeId = SystemFields.isFieldType(objectFunctTypeDef.as, 'link') ? objectFunctTypeDef.link : objectFunctTypeDef._id;

            return saveAndReturn(calcId, counter, type, data, funct, null, await Promise.all(DataManager.getCollection(funct.typeId).find({_id: {$in: data[funct.typeId]}}).map(async function(d){
              return await CalcFunctions.evaluate(counter + 1, calcId, type, d, subFunct);
            })));
          }else {
            return saveAndReturn(calcId, counter, type, data, funct, "A calculation seems to have encountered some data without content in objects.", []);
          }
        }else if(funct.op =="object"){
          // _.isArray tests if the field contains an array of ids or just an id as links have id but panels have arrays of ids
          if(data && !_.isEmpty(data[funct.typeId])){
            // console.log("GET OBJECT", {funct, data});
            const objectFunctTypeDef = Types.findOne(funct.typeId);
            // get the actual object _id if this is a link otherwise, assume it was an object already
            const objectTypeId = SystemFields.isFieldType(objectFunctTypeDef.as, 'link') ? objectFunctTypeDef.link : objectFunctTypeDef._id;
            const subFunct = _.findWhere(type.formula, {id: funct.elem[0]});

            if(_.isArray(data[funct.typeId]) && data[funct.typeId].length > 0){
              // return await CalcFunctions.evaluate(counter + 1, calcId, type, DataManager.getCollection(objectTypeId).findOne({_id: data[funct.typeId][0]}), _.findWhere(type.formula, {id: funct.elem[0]}));
              return saveAndReturn(calcId, counter, type, data, funct, null, await Promise.all(DataManager.getCollection(objectTypeId).find({_id: {$in: data[funct.typeId]}}).map(async function(d){
                return await CalcFunctions.evaluate(counter + 1, calcId, type, d, subFunct);
              })));
            }else{
              return saveAndReturn(calcId, counter, type, data, funct, null, await CalcFunctions.evaluate(counter + 1, calcId, type, DataManager.getCollection(objectTypeId).findOne({_id: data[funct.typeId]   }), subFunct));
            }
          }else {
            if(Meteor.isDevelopment) console.warn("A calculation seems to have encountered some data without content in object.");
            return saveAndReturn(calcId, counter, type, data, funct, null, null);
          }
        }else if(funct.op =="field" || funct.op =="internalfield" || funct.op == "metafield"){
          if(data){
            const fieldVal = data[funct.typeId];
            if(!_.isNull(fieldVal) && !_.isUndefined(fieldVal)){
              return saveAndReturn(calcId, counter, type, data, funct, null, (TypeCheck.isNumber(fieldVal))? parseFloat(fieldVal): fieldVal); // return the data from the field, returns the value, ensure it's a number it if actually is a number
            }else {
              return saveAndReturn(calcId, counter, type, data, funct, "A calculation seems to have encountered some data without a value in field.", null);
            }
          }else {
            return saveAndReturn(calcId, counter, type, data, funct, "A calculation seems to have encountered some data without content in field.", null);
          }
        }else if(funct.op =="value"){
          return saveAndReturn(calcId, counter, type, data, funct, null, (TypeCheck.isNumber(funct.val))? parseFloat(funct.val): funct.val); //returns the value, ensure it's a number it if actually is a number
        }else if(funct.op =="search"){
          // console.log("SEARCH EXEC", {calcId, counter, type, data, funct});
          const queryFilt = { }; //typeId: typeId, override: {$ne: true}

          // if(ids && _.isArray(ids) && ids.length > 0){
          //   queryFilt._id = {$in: ids};
          // }

          const rebuiltFilters = FilterTools.rebuildFilter(funct.filter);
          if(rebuiltFilters){
            if(rebuiltFilters.$and) queryFilt.$and = rebuiltFilters.$and;
            else if(rebuiltFilters.$or) queryFilt.$or = rebuiltFilters.$or;
          }
          // if(parentId) queryFilt.prts = parentId;

          // if(text && text.length && text.length > 0){
          //   queryFilt.$text = {
          //     $search: text,
          //     // $language: MongoUtils.languageTextSearchCheck(lang && lang.split("-")[0]),
          //   };
          // }

          // NO CHECKING ON DATA VISIBILITY IN CALCULATIONS to avoid limiting functionalities. USE WITH CARE (The app performs calculations, not the users)
          // // in case of restrictions on data visibility
          // // const type = Types.findOne(typeId, {fields: {appId: 1}});
          // if(!SystemRoles.hasRight('view', 'all-data', typeId, this.userId, 633) && SystemRoles.hasRight('view', 'self-data', typeId, this.userId, 390)){
          //   queryFilt.by = this.userId;
          // }
          const subFunct = _.findWhere(type.formula, {id: funct.elem[0]});
          return saveAndReturn(calcId, counter, type, data, funct, null, await Promise.all(DataManager.getCollection(funct.typeId).find(queryFilt).map(async function(d){
            // console.log("search result", d);
            return await CalcFunctions.evaluate(counter + 1, calcId, Types.get(funct.typeId), d, subFunct);
          })));
        }else{ // all other functions
          if(!funct.op){
            return saveAndReturn(calcId, counter, type, data, funct, ["CALCULATION FUNCTION MISSING", JSON.stringify(funct)], null);
          }else{
            try{
              const evalValues = await Promise.all(funct.elem.map(async (functId)=>{
                return await CalcFunctions.evaluate(counter + 1, calcId, type, data, _.findWhere(type.formula, {id: functId}));
              }));

              if(Meteor.isDevelopment){
                const fnDef = CalcFunctions.getFunctionDetails(funct.op);
                // console.log("CALCULATION STEP", {op: funct.op, funct, calcId, evalValues, fnDef});
              }
              return saveAndReturn(calcId, counter, type, data, funct, null, await CalcFunctions.functions[funct.op](...(evalValues)));
            }catch(error){
              return saveAndReturn(calcId, counter, type, data, funct, JSON.stringify(error), null);
            }
          }
        }
      }
    }
  },
  //functions
  functions: {
    avg(...args){
      const values = parseInput(...args);
      let sum = 0;
      let count = 0;
      for(let i=0; i < values.length; i++ ){
        const item = values[i];
        if(TypeCheck.isNumber(item)){
          sum+= parseFloat(item);
          count++;
        }
      }
      return (count>0)? sum/count : null;
    },
    sum(...args){
      const values = parseInput(...args);
      let sum = 0;
      for(let i=0; i < values.length; i++ ){
        sum+= values[i] || 0;
      }
      return sum;
    },
    sub(...args){
      const values = parseInput(...args);
      if(values.length > 0){
        let sub = values[0];
        for(let i=1; i < values.length; i++ ){
          sub-= values[i] || 0;
        }
        return sub;
      }else return 0;
    },
    mult(...args){
      const values = parseInput(...args);
      if(values.length > 0){
        let mult = values[0];
        for(let i=1; i < values.length; i++ ){
          mult*= values[i] || 0;
        }
        return mult;
      }else return 0;
    },
    div(...args){
      const values = parseInput(...args);
      if(values.length > 0){
        let div = values[0];
        for(let i=1; i < values.length; i++ ){
          div/= values[i] || 1;
        }
        return div;
      }else return 0;
    },
    pow(base, exponent){
      return Math.pow(base, exponent);
    },
    abs(number){
      return Math.abs(number);
    },
    round(number, precision){
      const multiplier = Math.pow(10, precision);
      return Math.round(number*multiplier)/multiplier;
    },
    sentimentScore(text){
      const s = sentiment(""+text);
      if(s && s.score != null)
        return s.score;
    },
    sentimentScoreFr(text){
      const s = sentimentFR(""+text);
      if(s && s.score != null)
        return s.score;
    },
    textPreview(text, number){
      const cleanText = parseOutHTML(text);
      let index = -1;
      const endOfSentence = /[.?!]/;
      const space = /\s/;
      const maxSize = Math.min(cleanText.length, number);

      for(let i = 0; i < maxSize; i++) {
        if(endOfSentence.test(cleanText[i])){
          const newIndex = i+1;
          if(cleanText.length <= newIndex || (cleanText.length > newIndex && space.test(cleanText[i+1]))){
            index = newIndex;
          }
        }
      }

      return cleanText.substr(0, index);
    },
    concat(...args){
      return parseInput(...args).join('');
    },
    join(separator, ...args){
      return parseInput(...args).join(separator);
    },
    min(...args){
      return Math.min(...parseInput(...args));
    },
    max(...args){
      return Math.max(...parseInput(...args));
    },
    length(text){
      return (""+text).length;
    },
    lengtharray(array){
      return _.isArray(array) && array.length || null;
    },
    makeArray(...args) {
      const array = [];
      if(args){
        for(let i=0; i < args.length; i++){
          array.push(args[i]);
        }
      }
      return array;
    },
    trigger(calc, ...args){
      return calc;
    },
    ifThenElse(condition, ifTrue = null, ifFalse = null){
      return condition? ifTrue: ifFalse;
    },
    hasValue(value){
      return !s.isBlank(value);
    },
    now(){
      return moment().toISOString();
    },
    // momentjs(date, momentfunct, ...args){
    //   if(date && momentfunct){
    //     const mObj = moment(date);
    //     if(mObj && mObj.isValid() && _.isFunction(mObj[momentfunct])){
    //       return moment(date)[momentfunct](...args).toISOString();
    //     }
    //   }
    // },
    // momentduration(duration, momentdurfunct, ...args){
    //   if(duration){
    //     const mObj = moment.duration(duration);
    //     if(mObj && mObj.isValid() && _.isFunction(mObj[momentdurfunct])){
    //       return moment(date)[momentdurfunct](...args).toISOString();
    //     }
    //   }
    // },
    add(date, duration){
      if(date && duration) return moment(date).add(moment.duration(duration)).toISOString();
    },
    subtract(date, duration){
      if(date && duration) return moment(date).subtract(moment.duration(duration)).toISOString();
    },
    startOf_year(date){
      if(date) return moment(date).startOf('year').toISOString();
    },
    endOf_year(date){
      if(date) return moment(date).endOf('year').toISOString();
    },
    startOf_month(date){
      if(date) return moment(date).startOf('month').toISOString();
    },
    endOf_month(date){
      if(date) return moment(date).endOf('month').toISOString();
    },
    startOf_quarter(date){
      if(date) return moment(date).startOf('quarter').toISOString();
    },
    endOf_quarter(date){
      if(date) return moment(date).endOf('quarter').toISOString();
    },
    startOf_week(date){
      if(date) return moment(date).startOf('isoWeek').toISOString();
    },
    endOf_week(date){
      if(date) return moment(date).endOf('isoWeek').toISOString();
    },
    startOf_day(date){
      if(date) return moment(date).startOf('day').toISOString();
    },
    endOf_day(date){
      if(date) return moment(date).endOf('day').toISOString();
    },
    startOf_hour(date){
      if(date) return moment(date).startOf('hour').toISOString();
    },
    endOf_hour(date){
      if(date) return moment(date).endOf('hour').toISOString();
    },
    startOf_minute(date){
      if(date) return moment(date).startOf('minute').toISOString();
    },
    endOf_minute(date){
      if(date) return moment(date).endOf('minute').toISOString();
    },
    startOf_second(date){
      if(date) return moment(date).startOf('second').toISOString();
    },
    endOf_second(date){
      if(date) return moment(date).endOf('second').toISOString();
    },
    getDuration(dateStart, dateEnd){
      if(dateStart && dateEnd){
        const momentStart = moment(dateStart);
        const momentEnd = moment(dateEnd);
        if(momentStart && momentEnd && momentStart.isValid() && momentEnd.isValid()){
          const mDur = moment.duration(momentEnd.diff(momentStart))
          if(mDur && mDur.isValid()){
            return mDur.toISOString();
          }
        }
      }
    },
    makeEvent(dateStart, dateEnd){
      if(dateStart && dateEnd){
        const momentStart = moment(dateStart);
        const momentEnd = moment(dateEnd);
        if(momentStart && momentEnd && momentStart.isValid() && momentEnd.isValid()){
          const duration = moment.duration(momentEnd.diff(momentStart))
          if(duration && duration.isValid()){
            return {
              start: momentStart.toISOString(),
              duration: duration.toISOString(),
              end: momentEnd.toISOString()
            }
          }
        }
      }
    },
    makeEventDurStart(dateStart, duration){
      if(dateStart && duration){
        const momentStart = moment(dateStart);
        if(momentStart && momentStart.isValid()){
          const mDur = moment.duration(duration)
          if(mDur && mDur.isValid()){
            return {
              start: momentStart.toISOString(),
              duration: mDur.toISOString(),
              end: momentStart.clone().add(mDur).toISOString()
            }
          }
        }
      }
    },
    makeEventDurEnd(dateEnd, duration){
      if(dateEnd && duration){
        const momentEnd = moment(dateEnd);
        if(momentEnd && momentEnd.isValid()){
          const mDur = moment.duration(duration)
          if(mDur && mDur.isValid()){
            return {
              start: momentEnd.clone().subtract(mDur).toISOString(),
              duration: mDur.toISOString(),
              end: momentEnd.toISOString()
            }
          }
        }
      }
    },
    makeDateTime(date, time){
      if(date && time)
        return moment(date+' '+time, 'YYYY-MM-DD HH:mm:ss').toISOString();
    },
    makeDate(date){
      return moment(date).format("YYYY-MM-DD");
    },
    makeISODate(date, format){
      if(date)
        return moment(date, format || moment.ISO_8601).toISOString();
    },
    eventToStartDate(event){
      if(event && event.start){
        return event.start;
      }
    },
    eventToEndDate(event){
      if(event && event.end){
        return event.end;
      }
    },
    eventToDuration(event){
      if(event && event.duration){
        return event.duration;
      }
    },
    durToDecHrs(duration){
      if(duration)
        return moment.duration(duration).asHours();
    },
    async addressInfo(addressSearchString){
      if(addressSearchString){
        const addr = encodeURI(addressSearchString.substring(0,1000).trim());
        if(addr){
          try{
            // cache this if too many repeated calls with the same search string
            // console.log("opencagedata.com call", addr);
            const response = await HTTP.get('https://api.opencagedata.com/geocode/v1/json?key='+Meteor.settings.public.mapping.geocoding+'&q='+addr); // protect API, 1000 characters allowed only
            // console.log(response);
            if(response.statusCode == 200){
              // console.log("addressInfo", response.data.results);
              return response.data.results;
            }else{
              if(Meteor.isDevelopment){
                console.log('error in geocoding', 'https://api.opencagedata.com/geocode/v1/json?key=KEY&q='+addr, response);
              }else{
                Meteor.call("sendFeedbackEmail", "SIMITLESS SYSTEM", "GEOCODING error?", "Max quotas may have been reached using https://opencagedata.com/. (REMINDER: KEY IS PUBLIC WHILE FREE...)"+ response.status+"\n\n"+'https://api.opencagedata.com/geocode/v1/json?key='+Meteor.settings.public.mapping.geocoding+'&q='+addr, function(error, result){
                  if(error) console.error("Max quotas may have been reached using https://opencagedata.com/ - 1", error); // need to call it explicitely as processErrorLoc generator and processError does not exists at the moment of declaration of connection and this is on server
                });
              }
              // throw new Meteor.Error('Localization error: '+ response.status);
            }
          }catch(e){
            if(Meteor.isDevelopment){
              console.log('error in geocoding', 'https://api.opencagedata.com/geocode/v1/json?key=KEY&q='+addr, e);
            }else{
              Meteor.call("sendFeedbackEmail", "SIMITLESS SYSTEM", "GEOCODING error?", "Max quotas may have been reached using https://opencagedata.com/. (REMINDER: KEY IS PUBLIC WHILE FREE...)"+"\n\n"+'https://api.opencagedata.com/geocode/v1/json?key='+Meteor.settings.public.mapping.geocoding+'&q='+addr+"\n\n"+ JSON.stringify(e), function(error, result){
                if(error) console.error("Max quotas may have been reached using https://opencagedata.com/ - 2", error); // need to call it explicitely as processErrorLoc generator and processError does not exists at the moment of declaration of connection and this is on server
              });
            }
          }
        }
      }else{
        console.log("opencagedata address search, no address for search, ignoring");
      }
    },
    async addressCoordinates(addressSearchString){
      const results = await CalcFunctions.functions.addressInfo(addressSearchString);
      if(results && results[0]){
        const location =  results[0].geometry;
        if(location){
          return {
            type:'Point',
            coordinates: [
              Math.round(location.lng*1000000)/1000000,
              Math.round(location.lat*1000000)/1000000
            ],
            properties: {
              address: results[0].formatted,
            }
            // accuracy: currentPosition.accuracy
          };
        }
      }
    },

    getField: DottedFields.set,
    setField: DottedFields.get,
    hasField: DottedFields.has,

    reverse(array) {
      if(_.isArray(array)){
        return array.reverse();
      }
    },
    sortObjects(array, field, order) {
        if(order == 'desc' || order ==-1 || order =='d' || order == '>')
          return _.sortBy(array, field).reverse();
        else
          return _.sortBy(array, field);
    },
    naturalSortObjects(array, field, order) {
        if(order == 'desc' || order ==-1 || order =='d' || order == '>')
          return _.sortBy(array, (v1, v2) => s.naturalCmp(v1[field], v2[field])).reverse();
        else
          return _.sortBy(array, (v1, v2) => s.naturalCmp(v1[field], v2[field]));
    },
    sort(array, order) {
      if(array && _.isArray(array)){
        const a = array.sort();
        if(order == 'desc' || order ==-1 || order =='d' || order == '>'){
          return a.reverse();
        }else{
          return a;
        }
      }
    },
    naturalSort(array, order) {
      if(array && _.isArray(array)){
        const a = array.sort(s.naturalCmp);
        if(order == 'desc' || order ==-1 || order =='d' || order == '>'){
          return a.reverse();
        }else{
          return a;
        }
      }
    },

    round(value, precision){
      const mult = Math.pow(10, _.isNumber(precision) && precision || 0);
      return Math.round(value*mult)/mult;
    },
    ceil(value){
      return Math.ceil(value);
    },
    floor(value){
      return Math.floor(value);
    },
    modulo(value, modulo){
      return value % modulo;
    },
    not(arg) {
      return !arg;
    },
    moreThan(value1, value2) {
      return value1 > value2;
    },
    lessThan(value1, value2) {
      return value1 < value2;
    },
    moreEqualThan(value1, value2) {
      return value1 >= value2;
    },
    lessEqualThan(value1, value2) {
      return value1 <= value2;
    },
    between(value1, value2, value3) {
      return (value2 < value1 && value1 < value3) || (value2 > value1 && value1 > value3);
    },
    betweenIncluding(value1, value2, value3) {
      return (value2 <= value1 && value1 <= value3) || (value2 >= value1 && value1 >= value3);
    },
    either(...args) {
      for (let i = 0; i < args.length-1; i++) {
        if(args[i]) return args[i];
      }
      return args[args.length-2]; // the last value of arg would be the objec with hash, we don't want to return it
    },
    allTrue(...args){
      if(args && _.isObject(args[args.length-1]) && _.isObject(args[args.length-1].hash)) args.pop(); // remove context object of blaze if it is there
      for (let i = 0; i < args.length-1; i++) {
        if(!args[i]) return false;
      }
      return args[args.length-1]; // the last value of arg would be the object with hash, we don't want to return it
    },
    equalValue(value1, value2) {
        return value1 == value2;
    },
    equalObjects(object1, object2) {
        return _.isEqual(object1, object2);
    },
    containsValue(array, value) {
        if (array && array.length)
          return !!~array.indexOf(value);
        else return false;
    },
    ensureArray: _.ensureArray,
    count(object){ // from lengthOf from blaze own logics
      // console.log("COUNT FUNCTION", object);
      if(object){
        if(object.hasOwnProperty("length")){
          return object.length;
        }else if(object.count && _.isFunction(object.count)){
          return object.count();
        }else if(_.isObject(object)){
          return _.keys(object).length;
        }else if(_.isNumber(object)){
          return (''+object).length;
        }
      }
    },
    lastItem(array) {
      if(array && array.length > 0) return array[array.length - 1];
      else if(array && _.isFunction(array.count) && array.count() > 0){ const a = array.fetch(); return a[a.length - 1]; }
    },
    firstItem(array) {
      if(array && array.length > 0) return array[0];
      else if(array && _.isFunction(array.count) && array.count() > 0) array.fetch()[0];
    },
    nthItem(array, index) {
      if(array && array.length > index) return array[index];
      else if(array && _.isFunction(array.count) && array.count() > index) array.fetch()[index]
    },

    isNumber: TypeCheck.isNumber, //(value)
    isArray: TypeCheck.isArray, //(value)
    isObject: TypeCheck.isObject, //(value)
    isDate: TypeCheck.isDate, //(value)
    isDateTime: TypeCheck.isDateTime, //(value)
    isUrl: TypeCheck.isUrl, //(value)


    stringify: JSON.stringify, //(value[, replacer[, space]]
    // jsonparse: JSON.parse // safety?
    percentageOf(value, percentage){
      return value / 100 * percentage;
    },
    taxIncluded(value, percentage){
      return value * (1 + percentage/100);
    },
    progressPercent(value, target){
      if(target!=0)
        return 100*value/target
      else return null;
    },
    crossMultiply(a,b,c,d){ //a/b = c/d, with one missing
      if(!a && b && c && d){
        return (b*c)/d;
      }else if(a && !b && c && d){
        return (a*d)/c;
      }else if(a && b && !c && d){
        return (a*d)/b;
      }else if(a && b && c && !d){
        return (b*c)/a;
      } else return null;
    },
    today(){
      return moment().format("YYYY-MM-DD");
    },
    rand(){
      return Math.random();
    },
    randInt(max = 100, min = 0){
      return Math.floor(min + (Math.random() * (max - min)));
    },

    //http://esamattis.github.io/underscore.string/
    numberFormat: s.numberFormat, //(number, [ decimals=0, decimalSeparator='.', orderSeparator=','])
    levenshtein: s.levenshtein, //(string1, string2)
    capitalize: s.capitalize, //(string, [lowercaseRest=false])
    decapitalize: s.decapitalize, //(string)
    chop: s.chop, //(string, step)
    clean: s.clean, //(string)
    cleanDiacritics: s.cleanDiacritics, //(string)
    chars: s.chars, //(string)
    swapCase: s.swapCase, //(string)
    textIncludes: s.include, //(string, substring)
    countChar: s.count, //(string, substring)
    escapeHTML: s.escapeHTML, //(string)
    unescapeHTML: s.unescapeHTML, //(string)
    insertInString: s.insert, //(string, index, substring)
    replaceAll: s.replaceAll,
    isBlank: s.isBlank, //(string)
    splitLines: s.lines,  //(str)
    reverseText: s.reverse, //(str)
    dedent: s.dedent, //(str, [pattern])
    spliceText: s.splice, //(string, index, howmany, substring)
    startsWith: s.startsWith, //(string, starts, [position])
    endsWith: s.endsWith, //(string, ends, [position])
    predecessor: s.pred, //(string)
    successor: s.succ, //(string)
    titleize: s.titleize, //(string)
    camelize: s.camelize, //(string, [decapitalize=false])
    classify: s.classify, //(string)
    underscored: s.underscored, //(string)
    dasherize: s.dasherize, //(string)
    humanize: s.humanize, //(string)
    trim: s.trim, //(string, [characters])
    ltrim: s.ltrim, //(string, [characters])
    rtrim: s.rtrim, //(string, [characters])
    truncate: s.truncate, //(string, length, [truncateString = '...'])
    words: s.words, //(str, delimiter=/\s+/)
    sprintf: s.sprintf, //(string format, ...arguments)
    pad: s.pad, //(str, length, [padStr, type])
    lpad: s.lpad, //(str, length, [padStr])
    rpad: s.rpad, //(str, length, [padStr])
    lrpad: s.lrpad, //(str, length, [padStr])
    toNumber: s.toNumber, //(string, [decimals])
    searchStringRight: s.strRight, //(string, pattern)
    searchStringRightBack: s.strRightBack, //(string, pattern)
    searchStringLeft: s.strLeft, //(string, pattern)
    searchStringLeftBack: s.strLeftBack, //(string, pattern)
    stripTags: s.stripTags, //(string)
    toSentence: s.toSentence, //(array, [delimiter, lastDelimiter])
    toSentenceSerial: s.toSentenceSerial, //(array, [delimiter, lastDelimiter])
    repeat: s.repeat, //(string, count, [separator])
    surround: s.surround, //(string, wrap)
    quote: s.quote, //(string, quoteChar)
    unquote: s.unquote, //(string, quoteChar)
    slugify: s.slugify, //(string)
    naturalCmp: s.naturalCmp, //(string1, string2)
    toBoolean: s.toBoolean, //(string)

    upperCase(value){
      if(_.isString(value)) return s(value).toUpperCase();
    },
    lowerCase(value){
      if(_.isString(value)) return s(value).toLowerCase();
    },
    split(value, splitter){
      if(_.isString(value)) return s(value).split(splitter);
    },
    replace(value, pattern, replacement){
      if(_.isString(value)) return s(value).replace(pattern, replacement);
    },
    slice(value, start, end){
      if(_.isString(value)) return s(value).slice(start, end);
    },

    properCase: s.titleize, //(string)
    repts: s.repeat, //(string, count, [separator]),
    substring(string, start, end){
        if(_.isString(value)) return s(value).substring(start, end);
    },
    substringFromStart(string, end){
      if(_.isString(value)) return s(value).substring(0, end);
    },
    substringToEnd(string, start){
      if(_.isString(value)) return s(value).substring(start, value.length);
    },
    substringFromEnd(string, startFromEnd){
      if(_.isString(value)) return s(value).substring(Math.max(value.length-startFromEnd, 0), value.length);
    },

    /**
     * Copy of Excel's PMT function.
     * Credit: http://stackoverflow.com/questions/2094967/excel-pmt-function-in-js
     * FOUND ON: https://gist.github.com/maarten00/23400873d51bf2ec4eeb
     *
     * @param rate_per_period       The interest rate for the loan.
     * @param number_of_payments    The total number of payments for the loan in months.
     * @param present_value         The present value, or the total amount that a series of future payments is worth now;
     *                              Also known as the principal.
     * @param future_value          The future value, or a cash balance you want to attain after the last payment is made.
     *                              If fv is omitted, it is assumed to be 0 (zero), that is, the future value of a loan is 0.
     * @param type                  Optional, defaults to 0. The number 0 (zero) or 1 and indicates when payments are due.
     *                              0 = At the end of period
     *                              1 = At the beginning of the period
     * @returns {number}
     */
    PMT(rate_per_period, number_of_payments, present_value, future_value, type){ // Regular payments, Returns the periodic payment of an annuity based on regular payments and a fixed periodic interest rate.
      future_value = typeof future_value !== 'undefined' ? future_value : 0;
      type = typeof type !== 'undefined' ? type : 0;
    	if(rate_per_period != 0.0){
    		// Interest rate exists
    		var q = Math.pow(1 + rate_per_period, number_of_payments);
    		return -(rate_per_period * (future_value + (q * present_value))) / ((-1 + q) * (1 + rate_per_period * (type)));

    	} else if(number_of_payments != 0.0){
    		// No interest rate, but number of payments exists
    		return -(future_value + present_value) / number_of_payments;
    	}

    	return 0;
    },
    regexp(string, flags){
      return new Regexp(string);
    }
  }
};



[ // addressInfoContent =
  "annotations",
    "annotations.DMS",
    "annotations.MGRS",
    "annotations.Maidenhead",
    "annotations.Mercator",
    "annotations.OSM",
      "annotations.OSM.note_url",
      "annotations.OSM.url",
    "annotations.UN_M49",
      "annotations.UN_M49.regions",
      "annotations.UN_M49.statistical_groupings",
    "annotations.callingcode",
    "annotations.currency",
      "annotations.currency.alternate_symbols",
      "annotations.currency.decimal_mark",
      "annotations.currency.html_entity",
      "annotations.currency.iso_code",
      "annotations.currency.iso_numeric",
      "annotations.currency.name",
      "annotations.currency.smallest_denomination",
      "annotations.currency.subunit",
      "annotations.currency.subunit_to_unit",
      "annotations.currency.symbol",
      "annotations.currency.symbol_first",
      "annotations.currency.thousands_separator",
    "annotations.flag",
    "annotations.geohash",
    "annotations.qibla",
    "annotations.roadinfo",
      "annotations.roadinfo.drive_on",
      "annotations.roadinfo.speed_in",
      // "annotations.roadinfo.road",
      // "annotations.roadinfo.road_type",
      // "annotations.roadinfo.road_reference",
      // "annotations.roadinfo.road_reference_intl",
      // "annotations.roadinfo.lanes",
      // "annotations.roadinfo.maxspeed",
      // "annotations.roadinfo.oneway",
      // "annotations.roadinfo.toll",
      // "annotations.roadinfo.surface",
      // "annotations.roadinfo.width",
    "annotations.sun",
      "annotations.sun.rise",
      "annotations.sun.rise.apparent",
      "annotations.sun.rise.astronomical",
      "annotations.sun.rise.civil",
      "annotations.sun.rise.nautical",
      "annotations.sun.set",
      "annotations.sun.set.apparent",
      "annotations.sun.set.astronomical",
      "annotations.sun.set.civil",
      "annotations.sun.set.nautical",
    "annotations.timezone",
      "annotations.timezone.name",
      "annotations.timezone.now_in_dst",
      "annotations.timezone.offset_sec",
      "annotations.timezone.offset_string",
      "annotations.timezone.short_name",
    "annotations.what3words", //(.words),
  "components",
    "components.ISO_3166-1_alpha-2",
    "components.ISO_3166-1_alpha-3",
    "components.continent",
    "components.country",
    "components.country_code",
    "components.county",
    "components.local_administrative_area",
    "components.political_union",
    "components.postcode",
    "components.state",
  "formatted",
  "geometry"
].forEach((field)=>{
  CalcFunctions.functions[s.camelize(('addressInfo_'+field).replace(/\./g,'_'))] = async function(addressSearchString){
    const results = await CalcFunctions.functions.addressInfo(addressSearchString);
    // console.log("addressFunctionAccessor", {results, fistItem: results && results[0], field, value: results && results[0] && DottedFields.get(results, field)});
    return (results && results[0] && DottedFields.get(results[0], field)) || null;
  }
});


[
  "compact",
  "flatten",
  "size",
  "uniq"
].forEach((field)=>{
  CalcFunctions.functions[field] = function(array){
    if(array && _.isArray(array)){
      return _[field](array);
    }
  }
});


// more functions for inspiration on https://support.office.com/en-us/article/Excel-functions-by-category-5f91f4e9-7b42-46d2-9bd1-63f26a86c0eb
