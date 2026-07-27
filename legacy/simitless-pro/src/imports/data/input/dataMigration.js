import { SystemFields } from '/imports/tools/systemfields.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { Locale } from '/imports/locales/';

//console.log("LOAD dataMigration.js");

let moment = null, FileToolsServer = null;

if(Meteor.isServer) {
  import { FileToolsServer as FTS } from '/imports/tools/uploadZone/server/fileTools.js';
  import momentLib from 'moment';
  FileToolsServ = FTS;
  moment = momentLib;
}else if(Meteor.isClient){
  import momentLib from '/imports/tools/client/momentWithLocale.js';
  moment = momentLib;
}

function parseDate (value, {formatIn = null, formatOut = null} = {}){ // parseDate(val, {formatOut: 'YYYY-MM-DD'})
  // parse in
  let parsedVal = null;
  if(value){
    if(formatIn){
      parsedVal = moment(value, formatIn);
    }
    if(!(parsedVal && parsedVal.isValid())){
      parsedVal = moment(new Date(value));
    }
    if(!(parsedVal && parsedVal.isValid())){
      parsedVal = moment(value, ["DD-MM-YYYY", "DD-MM-YYYY HH:mm:ss", "MM-DD-YYYY", "LLLL", "llll", "LLL", "lll", "x", "X"], Locale.currentUserLocaleOrDefault());
    }
  } else {
    parsedVal = moment();
  }
  // parse out
  if(parsedVal && parsedVal.isValid()){
    if(formatOut){
      if(formatOut ==  "date"){
        return parsedVal.format('YYYY-MM-DD');
      }else if(formatOut ==  "ISO" || formatOut ==  "ISO8601" || formatOut ==  "datetime"){
        return parsedVal.toISOString();
      }else{
        return parsedVal.format(formatOut);
      }
    }else{
      return parsedVal; // return the moment object
    }
  }
  return null;
}

function nullify(){return null;}
function itself(val){return val;}
function lengthOfArray(val){return val && val.length;}
function hasElements(val){return val && val.length > 0;}
function deleteFileNullify(val, {orgId} = {}){ if(val && val.url){ FileToolsServer && FileToolsServer.removeS3Document(orgId, val); } return null;}
function emptyArray(){return [];}
function firstItem(val){ if(val && val.length > 0){ return val[0];}}
function arrayfy(val){return [val];}

export const DataMigration = {
  isMigration: function(asCodeFrom, asCodeTo){
    if(asCodeFrom != asCodeTo){
      const oldTypeDetails = SystemFields.getFieldType(asCodeFrom);
      const newTypeDetails = SystemFields.getFieldType(asCodeTo);
      return !!(newTypeDetails && oldTypeDetails && (newTypeDetails.storeAs != oldTypeDetails.storeAs) || (newTypeDetails.converters && newTypeDetails.converters.to && _.isFunction(newTypeDetails.converters.to)));
    }else{
      return false;
    }
  },
  isMigrationLossy: function(asCodeFrom, asCodeTo){
    const oldTypeDetails = SystemFields.getFieldType(asCodeFrom);
    const newTypeDetails = SystemFields.getFieldType(asCodeTo);
    const converter = DataMigration.getConverterDefinition(oldTypeDetails.storeAs, newTypeDetails.storeAs);
    return converter && converter.lossy;
  },
  isConverterLossy: function(from, to){
    const converter = DataMigration.getConverterDefinition(from, to);
    return converter && converter.lossy;
  },
  getConverterDefinition: function(oldStoreCode, newStoreCode){
    return _.findWhere(DataMigration.convertfunctions, { from: oldStoreCode, to: newStoreCode })
  },
  getConverter: async function(asCodeFrom, asCodeTo){
    const oldTypeDetails = SystemFields.getFieldType(asCodeFrom);
    const newTypeDetails = SystemFields.getFieldType(asCodeTo);
    const converter = DataMigration.getConverterDefinition(oldTypeDetails.storeAs, newTypeDetails.storeAs)
                        || { from: oldTypeDetails.storeAs, to: newTypeDetails.storeAs, lossy: false, args:[], fn: function(val){return val;}};

    const post = newTypeDetails.converters && newTypeDetails.converters.to && _.isFunction(newTypeDetails.converters.to) && (await newTypeDetails.converters.to()) || null;
    if(post){
      return _.extend({}, converter, {fn: function(...params){ return post(converter.fn(...params)); }});
    }else{
      return _.extend({}, converter, {fn: function(...params){ return converter.fn(...params); }});
    }
  },
  getDataDisplayValue: function(dataId, typeId){ // DataMigration.getDataDisplayValue(val)
    if(dataId && typeId){
      const data = DataManager.getCollection(typeId).findOne({_id: dataId}, {fields: {displ: 1, displc: 1}});
      if(data && data.displ){
        return data.displ;
      }
    }
    return "";
  },


  importArgsList: [
    {type: 'valuesMatchTrue', template: 'migrationValuesMatchTrue'}, // array
    {type: 'valuesMatchFalse', template: 'migrationValuesMatchFalse'}, // array
    {type: 'format', template: 'migrationFormat'}, // moment formatting string
    {type: 'joint', template: 'migrationJoint'}, //string
    {type: 'typeId', template: 'migrationTypeId'},  // typeId in the app
  ],
  //_.uniq(_.flatten(_.where(DataMigration.convertfunctions, {from: "array.string"}).map(fn => fn.args)))
  //_.uniq(_.flatten(_.where(DataMigration.convertfunctions, {from: "array.string"}).map(fn => fn.args)))

  //TODO add html
  ///////////////////// IMPORTANT NOTE, BEFORE USING, THESE METHODS ASSUME THAT NULL OR UNDEFINED VALUES HAVE BEEN FILTERED OUT ////////////////////////////////
  convertfunctions: [
    { from:"id",              to:"string",          lossy: false,  args:["typeId"],                                                 fn: function(val, {typeId} = {}){return val && typeId && DataMigration.getDataDisplayValue(val, typeId);} },
    { from:"boolean",         to:"string",          lossy: false,  args:["valTrue", "valFalse"],                                    fn: function(val, {valTrue = "true", valFalse = "false"} = {}){return (val)? valTrue: valFalse;} },
    { from:"number",          to:"string",          lossy: false,  args:["radix"],                                                  fn: function(val, {radix = 10} = {}){ if(TypeCheck.isNumber(val)) return val.toString(radix); else return null;} },
    { from:"date",            to:"string",          lossy: false,  args:["format"],                                                 fn: function(val, {format = "YYYY-MM-DD"} = {}){if(format == "YYYY-MM-DD") return val; else return parseDate(val, {formatOut: format});} },
    { from:"datetime",        to:"string",          lossy: false,  args:["format"],                                                 fn: function(val, {format = "ISO8601"} = {}){if(format == "ISO8601") return val; else return parseDate(val, {formatOut: format});} },
    { from:"event",           to:"string",          lossy: false,  args:["format"],                                                 fn: itself },
    { from:"file",            to:"string",          lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val && val.url){FileToolsServer && FileToolsServer.removeS3Document(orgId, val); return val.name;}} },
    { from:"position",        to:"string",          lossy: true,   args:[],                                                         fn: function(val  ){ SystemFields.getFieldType('latlng').toDisplayValue(val);} },
    { from:"array.string",    to:"string",          lossy: false,  args:["joint"],                                                  fn: function(val, {joint = ","} = {}){return (_.isArray(val) && val.join(joint)) || '';} },
    { from:"array.id",        to:"string",          lossy: true,   args:["typeId", "joint"],                                        fn: function(val, {typeId, joint = ","} = {}){return val && typeId && _.map(val, (v)=>{ return v && DataMigration.getDataDisplayValue(v, typeId);}).join(joint);} },
    { from:"array.boolean",   to:"string",          lossy: false,  args:["joint", "valTrue", "valFalse"],                           fn: function(val, {joint = ",", valTrue = "true", valFalse = "false"} = {}){return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("boolean", "string").fn(v,{valTrue,valFalse});}).join(joint);} },
    { from:"array.number",    to:"string",          lossy: false,  args:["joint", "radix"],                                         fn: function(val, {joint = ",", radix = 10} = {}){return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("number", "string").fn(v,{radix});}).join(joint);} },
    { from:"array.date",      to:"string",          lossy: false,  args:["joint", "format"],                                        fn: function(val, {joint = ",", format = "YYYY-MM-DD"} = {}){return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("date", "string").fn(v,{format});}).join(joint);} },
    { from:"array.datetime",  to:"string",          lossy: false,  args:["joint", "format"],                                        fn: function(val, {joint = ",", format = "ISO8601"} = {}){return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("datetime", "string").fn(v,{format});}).join(joint);} },
    { from:"array.event",     to:"string",          lossy: false,  args:["joint", "format"],                                        fn: function(val, {joint = ",", format = "ISO8601"} = {}){return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("event", "string").fn(v,{format});}).join(joint);} },
    { from:"array.file",      to:"string",          lossy: true,   args:["orgId", "joint"],                                         fn: function(val, {orgId, joint = ","} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("file", "string").fn(v, {orgId});}).join(joint);} },
    { from:"array.position",  to:"string",          lossy: true,   args:["joint"],                                                  fn: function(val, {joint = ","} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("position", "string").fn(v);}).join(joint);} },
    { from:"string",          to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"boolean",         to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"number",          to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"date",            to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"datetime",        to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"event",           to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"file",            to:"id",              lossy: true,   args:["orgId"],                                                  fn: deleteFileNullify },
    { from:"position",        to:"id",              lossy: true,   args:[],                                                         fn: function(val  ){return null;} },
    { from:"array.string",    to:"id",              lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){if(val.length > 0 && typeId && val[0] && DataManager.getCollection(typeId).findOne({_id: val[0]}, {fields: {_id: 1}})) return val[0]; else return null;} },
    { from:"array.id",        to:"id",              lossy: true,   args:[],                                                         fn: firstItem },
    { from:"array.boolean",   to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.number",    to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.date",      to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.datetime",  to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.event",     to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.file",      to:"id",              lossy: true,   args:["orgId", "typeId"],                                        fn: function(val, {orgId, typeId} = {}){return DataMigration.getConverterDefinition("file", "id").fn(DataMigration.getConverterDefinition("array.file", "file").fn(val, {orgId}), {orgId, typeId});} },
    { from:"array.position",  to:"id",              lossy: true,   args:[],                                                         fn: nullify },
    { from:"string",          to:"boolean",         lossy: true,   args:["valuesMatchTrue", "valuesMatchFalse"],                    fn: function(val, {valuesMatchTrue=['true','yes'], valuesMatchFalse=['false','no']} = {}){if(!!~valuesMatchTrue.indexOf(val)) return true; else if(!!~valuesMatchFalse.indexOf(val)) return false; else return null;} },
    { from:"id",              to:"boolean",         lossy: true,   args:["typeId", "valuesMatchTrue", "valuesMatchFalse"],          fn: function(val, {typeId, valuesMatchTrue=['true','yes'], valuesMatchFalse=['false','no']} = {}){ const v = DataMigration.getDataDisplayValue(val, typeId); if(!!~valuesMatchTrue.indexOf(v)) return true; else if(!!~valuesMatchFalse.indexOf(v)) return true; else return null;} },
    { from:"number",          to:"boolean",         lossy: true,   args:["cutOff"],                                                 fn: function(val, {cutOff = 0} = {}){if(val)return val > cutOff;} },
    { from:"date",            to:"boolean",         lossy: true,   args:[],                                                         fn: function(val  ){return !!val;} },
    { from:"datetime",        to:"boolean",         lossy: true,   args:[],                                                         fn: function(val  ){return !!val;} },
    { from:"event",           to:"boolean",         lossy: true,   args:[],                                                         fn: function(val  ){return !!val;} },
    { from:"file",            to:"boolean",         lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val && val.url){FileToolsServer && FileToolsServer.removeS3Document(orgId, val); return true;}} },
    { from:"position",        to:"boolean",         lossy: true,   args:[],                                                         fn: function(val  ){return val && hasElements(val.coordinates)} },
    { from:"array.string",    to:"boolean",         lossy: true,   args:[],                                                         fn: hasElements },
    { from:"array.id",        to:"boolean",         lossy: true,   args:[],                                                         fn: hasElements },
    { from:"array.boolean",   to:"boolean",         lossy: true,   args:[],                                                         fn: hasElements },
    { from:"array.number",    to:"boolean",         lossy: true,   args:[],                                                         fn: hasElements },
    { from:"array.date",      to:"boolean",         lossy: true,   args:[],                                                         fn: hasElements },
    { from:"array.datetime",  to:"boolean",         lossy: true,   args:[],                                                         fn: hasElements },
    { from:"array.event",     to:"boolean",         lossy: true,   args:[],                                                         fn: hasElements },
    { from:"array.file",      to:"boolean",         lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){return DataMigration.getConverterDefinition("file", "boolean").fn(DataMigration.getConverterDefinition("array.file", "file").fn(val, {orgId}), {orgId});} },
    { from:"array.position",  to:"boolean",         lossy: true,   args:[],                                                         fn: hasElements },
    { from:"string",          to:"number",          lossy: false,  args:[],                                                         fn: function(val  ){ const num = (s.contains(val, ".") || _.contains(val, ","))? (parseFloat((val.indexOf(",") > val.indexOf(".") && s.count(val, ",") <= 1)? s.replaceAll(s.replaceAll(val, " ", ""), ".", ""): s.replaceAll(s.replaceAll(val, " ", ""), ",", ""))) : parseFloat(val); return (_.isNaN(num) || _.isNull(num) || _.isUndefined(num))? null: num;} },
    { from:"id",              to:"number",          lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){DataMigration.getConverterDefinition("string", "number").fn(DataMigration.getConverterDefinition("id", "string").fn(val, {typeId}));} },
    { from:"boolean",         to:"number",          lossy: true,   args:[],                                                         fn: function(val  ){return 1*val;} },
    { from:"date",            to:"number",          lossy: false,  args:[],                                                         fn: function(val  ){return parseDate(val, {formatOut: "x"});} },
    { from:"datetime",        to:"number",          lossy: false,  args:[],                                                         fn: function(val  ){return parseDate(val, {formatOut: "x"});} },
    { from:"event",           to:"number",          lossy: false,  args:[],                                                         fn: function(val  ){return parseDate(val.start, {formatOut: "x"});} },
    { from:"file",            to:"number",          lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val && val.url){FileToolsServer && FileToolsServer.removeS3Document(orgId, val); return val.size;}} },
    { from:"position",        to:"number",          lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.string",    to:"number",          lossy: true,   args:[],                                                         fn: lengthOfArray },
    { from:"array.id",        to:"number",          lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){return val && val.length;} },
    { from:"array.boolean",   to:"number",          lossy: true,   args:[],                                                         fn: lengthOfArray },
    { from:"array.number",    to:"number",          lossy: true,   args:[],                                                         fn: lengthOfArray },
    { from:"array.date",      to:"number",          lossy: true,   args:[],                                                         fn: lengthOfArray },
    { from:"array.datetime",  to:"number",          lossy: true,   args:[],                                                         fn: lengthOfArray },
    { from:"array.event",     to:"number",          lossy: true,   args:[],                                                         fn: lengthOfArray },
    { from:"array.file",      to:"number",          lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) return _.reduce(val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("file", "number").fn(v, {orgId});}), function(memo, num){ return memo + num; }, 0);} },
    { from:"array.position",  to:"number",          lossy: true,   args:[],                                                         fn: nullify },
    { from:"string",          to:"date",            lossy: true,   args:["format"],                                                 fn: function(val, {format = null} = {}){if(val) return parseDate(val, {formatIn: format, formatOut: "date"});} },
    { from:"id",              to:"date",            lossy: true,   args:["typeId", "format"],                                       fn: function(val, {typeId, format = null} = {}){if(val) return parseDate(DataMigration.getDataDisplayValue(val, typeId), {formatIn: format, formatOut: "date"});} },
    { from:"boolean",         to:"date",            lossy: true,   args:[],                                                         fn: function(val  ){if(val) return moment().format("YYYY-MM-DD");} },
    { from:"number",          to:"date",            lossy: false,  args:["format"],                                                 fn: function(val, {format = 'x'} = {}){if(val) return parseDate(val, {formatIn: format, formatOut: "date"});} },
    { from:"datetime",        to:"date",            lossy: false,  args:[],                                                         fn: function(val  ){if(val) return parseDate(val, {formatOut: "date"});} },
    { from:"event",           to:"date",            lossy: false,  args:[],                                                         fn: function(val  ){if(val) return parseDate(val.start, {formatOut: "date"});} },
    { from:"file",            to:"date",            lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val && val.url){FileToolsServer && FileToolsServer.removeS3Document(orgId, val); return parseDate(val.lastModified, {formatOut: "date"});} }},
    { from:"position",        to:"date",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.string",    to:"date",            lossy: true,   args:["format", "joint"],                                         fn: function(val, {format = null, joint =" "} = {}){if(val && val.length > 0) return (_.isArray(val) && parseDate(val.join(joint), {formatIn: format, formatOut: "date"})) || null; }},
    { from:"array.id",        to:"date",            lossy: true,   args:["typeId", "format", "joint"],                               fn: function(val, {typeId, format = null, joint =" "} = {}){if(val && val.length > 0) return parseDate(_.map(val, (v)=>{ return DataMigration.getDataDisplayValue(v, typeId);}).join(joint), {formatIn: format, formatOut: "date"});} },
    { from:"array.boolean",   to:"date",            lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return moment().format("YYYY-MM-DD");} },
    { from:"array.number",    to:"date",            lossy: true,   args:["format", "joint"],                                         fn: function(val, {format = null, joint =" "} = {}){if(val && val.length > 0) return (_.isArray(val) && parseDate(val.join(joint), {formatIn: format, formatOut: "date"})) || null;} },
    { from:"array.date",      to:"date",            lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0){ let sum = 0; let count = 0; for(let i = 0; i < val.length; i++ ){ if(val){sum += parseDate(val[i], {formatOut: "x"}); count++;}} return parseDate(sum/val.length, {formatIn: "x", formatOut: "YYYY-MM-DD"});}} },
    { from:"array.datetime",  to:"date",            lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0){ let sum = 0; let count = 0; for(let i = 0; i < val.length; i++ ){ if(val){sum += parseDate(val[i], {formatOut: "x"}); count++;}} return parseDate(sum/val.length, {formatIn: "x", formatOut: "YYYY-MM-DD"});}} },
    { from:"array.event",     to:"date",            lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0){ let sum = 0; let count = 0; for(let i = 0; i < val.length; i++ ){ if(val){sum += parseDate(val[i].start, {formatOut: "x"}); count++;}} return parseDate(sum/val.length, {formatIn: "x", formatOut: "YYYY-MM-DD"});}} },
    { from:"array.file",      to:"date",            lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){return DataMigration.getConverterDefinition("file", "date").fn(DataMigration.getConverterDefinition("array.file", "file").fn(val, {orgId}), {orgId});} },
    { from:"array.position",  to:"date",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"string",          to:"datetime",        lossy: true,   args:["format"],                                                 fn: function(val, {format = null} = {}){if(val) return parseDate(val, {formatIn: format, formatOut: "ISO"});} },
    { from:"id",              to:"datetime",        lossy: true,   args:["typeId", "format"],                                       fn: function(val, {typeId, format = null} = {}){if(val) return parseDate(DataMigration.getDataDisplayValue(val, typeId), {formatIn: format, formatOut: "ISO"});} },
    { from:"boolean",         to:"datetime",        lossy: true,   args:[],                                                         fn: function(val  ){if(val) return (new Date()).toISOString();} },
    { from:"number",          to:"datetime",        lossy: false,  args:["format"],                                                 fn: function(val, {format = "x"} = {}){if(val) return parseDate(val, {formatIn: format, formatOut: "ISO"});} },
    { from:"date",            to:"datetime",        lossy: true,   args:[],                                                         fn: function(val  ){if(val) return parseDate(val, {formatOut: "ISO"});} },
    { from:"event",           to:"datetime",        lossy: true,   args:[],                                                         fn: function(val  ){if(val) return parseDate(val.start, {formatOut: "ISO"});} },
    { from:"file",            to:"datetime",        lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val && val.url){FileToolsServer && FileToolsServer.removeS3Document(orgId, val); return parseDate(val.lastModified, {formatOut: "ISO"});}} },
    { from:"position",        to:"datetime",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.string",    to:"datetime",        lossy: true,   args:["format", "joint"],                                        fn: function(val, {format = null, joint = " "} = {}){if(val && val.length > 0) return (_.isArray(val) && parseDate(val.join(joint), {formatIn: format, formatOut: "ISO"})) || null;} },
    { from:"array.id",        to:"datetime",        lossy: true,   args:["typeId", "format"],                                       fn: function(val, {typeId, format = null} = {}){if(val && val.length > 0) return parseDate(_.map(val, (v)=>{ return DataMigration.getDataDisplayValue(v, typeId);}).join(" "), {formatIn: format, formatOut: "ISO"});} },
    { from:"array.boolean",   to:"datetime",        lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return (new Date()).toISOString();} },
    { from:"array.number",    to:"datetime",        lossy: true,   args:["format", "joint"],                                        fn: function(val, {format = null, joint = " "} = {}){if(val && val.length > 0) return (_.isArray(val) && parseDate(val.join(joint), {formatIn: format, formatOut: "ISO"})) || null;} },
    { from:"array.date",      to:"datetime",        lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0){ let sum = 0; let count = 0; for(let i = 0; i < val.length; i++ ){ if(val[i]){sum += parseDate(val[i], {formatOut: "x"}); count++;}} return parseDate(sum/val.length, {formatIn: "x", formatOut: "ISO"});}} },
    { from:"array.datetime",  to:"datetime",        lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0){ let sum = 0; let count = 0; for(let i = 0; i < val.length; i++ ){ if(val[i]){sum += parseDate(val[i], {formatOut: "x"}); count++;}} return parseDate(sum/val.length, {formatIn: "x", formatOut: "ISO"});}} },
    { from:"array.event",     to:"datetime",        lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0){ let sum = 0; let count = 0; for(let i = 0; i < val.length; i++ ){ if(val[i]){sum += parseDate(val[i].start, {formatOut: "x"}); count++;}} return parseDate(sum/val.length, {formatIn: "x", formatOut: "ISO"});}} },
    { from:"array.file",      to:"datetime",        lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){return DataMigration.getConverterDefinition("file", "datetime").fn(DataMigration.getConverterDefinition("array.file", "file").fn(val, {orgId}), {orgId});} },
    { from:"array.position",  to:"datetime",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"string",          to:"event",           lossy: true,   args:["format"],                                                 fn: function(val, {format = null} = {}){if(val) return parseDate(val, {formatIn: format, formatOut: "ISO"})+((~val.indexOf('/P'))?'/PT30M':'');} },
    { from:"id",              to:"event",           lossy: true,   args:["typeId", "format"],                                       fn: function(val, {typeId, format = null} = {}){if(val) return parseDate(DataMigration.getDataDisplayValue(val, typeId), {formatIn: format, formatOut: "ISO"})+'/PT30M';} },
    { from:"boolean",         to:"event",           lossy: true,   args:[],                                                         fn: function(val  ){if(val) return (new Date()).toISOString()+'/PT30M';} },
    { from:"number",          to:"event",           lossy: false,  args:["format"],                                                 fn: function(val, {format = "x"} = {}){if(val) return parseDate(val, {formatIn: format, formatOut: "ISO"})+'/PT30M';} },
    { from:"date",            to:"event",           lossy: true,   args:[],                                                         fn: function(val  ){if(val) return parseDate(val, {formatOut: "ISO"})+'/PT30M';} },
    { from:"datetime",        to:"event",           lossy: true,   args:[],                                                         fn: function(val  ){if(val) return parseDate(val, {formatOut: "ISO"})+'/PT30M';} },
    { from:"file",            to:"event",           lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val && val.url){FileToolsServer && FileToolsServer.removeS3Document(orgId, val); return parseDate(val.lastModified, {formatOut: "ISO"})+'/PT30M';}} },
    { from:"position",        to:"event",           lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.string",    to:"event",           lossy: true,   args:["format", "joint"],                                        fn: function(val, {format = null, joint = " "} = {}){if(val && val.length > 0 && _.isArray(val)){ const parsedDate = parseDate(val.join(joint), {formatIn: format, formatOut: "ISO"}); return (parsedDate && parsedDate+'/PT30M') || null;}} },
    { from:"array.id",        to:"event",           lossy: true,   args:["typeId", "format"],                                       fn: function(val, {typeId, format = null} = {}){if(val && val.length > 0) return parseDate(_.map(val, (v)=>{ return DataMigration.getDataDisplayValue(v, typeId);}).join(" "), {formatIn: format, formatOut: "ISO"})+'/PT30M';} },
    { from:"array.boolean",   to:"event",           lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return (new Date()).toISOString()+'/PT30M';} },
    { from:"array.number",    to:"event",           lossy: true,   args:["format", "joint"],                                        fn: function(val, {format = null, joint = " "} = {}){if(val && val.length > 0 && _.isArray(val)){ const parsedDate = parseDate(val.join(joint), {formatIn: format, formatOut: "ISO"}); return (parsedDate && parsedDate+'/PT30M') || null;}} },
    { from:"array.date",      to:"event",           lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0){ let sum = 0; let count = 0; for(let i = 0; i < val.length; i++ ){ if(val[i]){sum += parseDate(val[i], {formatOut: "x"}); count++;}} return parseDate(sum/val.length, {formatIn: "x", formatOut: "ISO"})+'/PT30M';}} },
    { from:"array.datetime",  to:"event",           lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0){ let sum = 0; let count = 0; for(let i = 0; i < val.length; i++ ){ if(val[i]){sum += parseDate(val[i], {formatOut: "x"}); count++;}} return parseDate(sum/val.length, {formatIn: "x", formatOut: "ISO"})+'/PT30M';}} },
    { from:"array.event",     to:"event",           lossy: true,   args:[],                                                         fn: firstItem },
    { from:"array.file",      to:"event",           lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){return DataMigration.getConverterDefinition("file", "event").fn(DataMigration.getConverterDefinition("array.file", "file").fn(val, {orgId}), {orgId});} },
    { from:"array.position",  to:"event",           lossy: true,   args:[],                                                         fn: nullify },
    { from:"string",          to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"id",              to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"boolean",         to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"number",          to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"date",            to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"datetime",        to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"event",           to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"position",        to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.string",    to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.id",        to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.boolean",   to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.number",    to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.date",      to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.datetime",  to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.event",     to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.file",      to:"file",            lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val && val.length > 0){ if(val.length > 1){ for(let i=1; i<val.length; i++){ if(val[i] && val[i].url){FileToolsServer && FileToolsServer.removeS3Document(orgId, val[i]);} } }; return val[0];}} },
    { from:"array.position",  to:"file",            lossy: true,   args:[],                                                         fn: nullify },
    { from:"string",          to:"position",        lossy: true,   args:[],                                                         fn: nullify }, //TODO try to interpret the string? geocoding?
    { from:"id",              to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"boolean",         to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"number",          to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"date",            to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"datetime",        to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"event",           to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"file",            to:"position",        lossy: true,   args:["orgId"],                                                  fn: deleteFileNullify },
    { from:"array.string",    to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.id",        to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.boolean",   to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.number",    to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.date",      to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.datetime",  to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.event",     to:"position",        lossy: true,   args:[],                                                         fn: nullify },
    { from:"array.file",      to:"position",        lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val && val.length > 0){ for(let i=0; i<val.length; i++){ if(val[i] && val[i].url){ FileToolsServer && FileToolsServer.removeS3Document(orgId, val[i]);} }} return null;} },
    { from:"array.position",  to:"position",        lossy: true,   args:[],                                                         fn: firstItem },
    { from:"string",          to:"array.string",    lossy: false,  args:["joint"],                                                  fn: function(val, {joint = ","} = {}){return (val && val.split(joint).map((v) => {if(!_.isEmpty(v))return v.trim()})) || [];} },
    { from:"id",              to:"array.string",    lossy: true,   args:["typeId", "joint"],                                        fn: function(val, {typeId, joint = ","} = {}){return DataMigration.getDataDisplayValue(val, typeId).split(joint).map((v) => {if(!_.isEmpty(v))return v.trim()});} },
    { from:"boolean",         to:"array.string",    lossy: false,  args:["valTrue", "valFalse"],                                    fn: function(val, {valTrue = "true", valFalse = "false"} = {}){ if(val != null) return [DataMigration.getConverterDefinition("boolean", "string").fn(val, {valTrue,valFalse})]} },
    { from:"number",          to:"array.string",    lossy: false,  args:["radix"],                                                  fn: function(val, {radix} = {}){ if(val != null) return [DataMigration.getConverterDefinition("number", "string").fn(val, {radix})]} },
    { from:"date",            to:"array.string",    lossy: false,  args:["format"],                                                 fn: function(val, {format = "YYYY-MM-DD"} = {}){ if(val != null) return [DataMigration.getConverterDefinition("date", "string").fn(val, {format})]} },
    { from:"datetime",        to:"array.string",    lossy: false,  args:["format"],                                                 fn: function(val, {format = "ISO8601"} = {}){ if(val != null) return [DataMigration.getConverterDefinition("datetime", "string").fn(val, {format})]} },
    { from:"event",           to:"array.string",    lossy: false,  args:["format"],                                                 fn: function(val, {format = "ISO8601"} = {}){ if(val != null) return [DataMigration.getConverterDefinition("event", "string").fn(val, {format})]} },
    { from:"file",            to:"array.string",    lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val != null && val.url) return [DataMigration.getConverterDefinition("file", "string").fn(val, {orgId})];} },
    { from:"position",        to:"array.string",    lossy: true,   args:[],                                                         fn: function(val  ){return [DataMigration.getConverterDefinition("position", "string").fn(val)];} },
    { from:"array.id",        to:"array.string",    lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("id", "string").fn(v, {typeId});});} },
    { from:"array.boolean",   to:"array.string",    lossy: true,   args:["valTrue", "valFalse"],                                    fn: function(val, {valTrue = "true", valFalse = "false"} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("boolean", "string").fn(v, {valTrue,valFalse});});} },
    { from:"array.number",    to:"array.string",    lossy: true,   args:["radix"],                                                  fn: function(val, {radix = 10} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("number", "string").fn(v,radix);});} },
    { from:"array.date",      to:"array.string",    lossy: true,   args:["format"],                                                 fn: function(val, {format = "YYYY-MM-DD"} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("date", "string").fn(v,{format});});} },
    { from:"array.datetime",  to:"array.string",    lossy: true,   args:["format"],                                                 fn: function(val, {format = "ISO8601"} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("datetime", "string").fn(v,{format});});} },
    { from:"array.event",     to:"array.string",    lossy: true,   args:["format"],                                                 fn: function(val, {format = "ISO8601"} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("datetime", "string").fn(v,{format});});} },
    { from:"array.file",      to:"array.string",    lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("file", "string").fn(v, {orgId});});} },
    { from:"array.position",  to:"array.string",    lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("position", "string").fn(v);});} },
    { from:"string",          to:"array.id",        lossy: true,   args:["typeId", "joint"],                                        fn: function(val, {typeId, joint = ","} = {}){return _.compact((val && val.split(joint).map((v) => {const id = v.trim(); if(!_.isEmpty(id) && typeId && id && DataManager.getCollection(typeId).findOne({_id: id}, {fields: {_id: 1}})) return id;})) || []); } },
    { from:"id",              to:"array.id",        lossy: true,   args:["typeId", "joint"],                                        fn: function(val, {typeId, joint = ","} = {}){const dataId = (val && val.split(joint).map((v) => {if(!_.isEmpty(v))return v.trim()})) || []; if(dataId && typeId && DataManager.getCollection(typeId).findOne({_id: dataId}, {fields: {_id: 1}})) return [dataId]; } },
    { from:"boolean",         to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"number",          to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"date",            to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"datetime",        to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"event",           to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"file",            to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"position",        to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.string",    to:"array.id",        lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){ if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "id").fn(v, {typeId});});} },
    { from:"array.boolean",   to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.number",    to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.date",      to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.datetime",  to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.event",     to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.file",      to:"array.id",        lossy: true,   args:[],                                                         fn: function(val, {orgId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("file", "id").fn(v, {orgId});});} },
    { from:"array.position",  to:"array.id",        lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"string",          to:"array.boolean",   lossy: true,   args:["joint", "valuesMatchTrue", "valuesMatchFalse"],           fn: function(val, {joint = ",", valuesMatchTrue=['true','yes'], valuesMatchFalse=['false','no']} = {}){return (val && val.split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "boolean").fn(v,{valuesMatchTrue,valuesMatchFalse});})) || [];} },
    { from:"id",              to:"array.boolean",   lossy: true,   args:["typeId", "joint", "valuesMatchTrue", "valuesMatchFalse"], fn: function(val, {typeId, joint = ",", valuesMatchTrue=['true','yes'], valuesMatchFalse=['false','no']} = {}){return DataMigration.getDataDisplayValue(val, typeId).split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "boolean").fn(v,{valuesMatchTrue,valuesMatchFalse});});} },
    { from:"boolean",         to:"array.boolean",   lossy: true,   args:[],                                                         fn: arrayfy },
    { from:"number",          to:"array.boolean",   lossy: true,   args:["cutOff"],                                                 fn: function(val, {cutOff = 0} = {}){ if(val != null) return [DataMigration.getConverterDefinition("number", "boolean").fn(val, {cutOff})]} },
    { from:"date",            to:"array.boolean",   lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [!!val]} },
    { from:"datetime",        to:"array.boolean",   lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [!!val]} },
    { from:"event",           to:"array.boolean",   lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [!!val]} },
    { from:"file",            to:"array.boolean",   lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val != null && val.url) return [DataMigration.getConverterDefinition("file", "boolean").fn(val, {orgId})];} },
    { from:"position",        to:"array.boolean",   lossy: true,   args:[],                                                         fn: function(val  ){return [DataMigration.getConverterDefinition("position", "boolean").fn(val)];} },
    { from:"array.string",    to:"array.boolean",   lossy: true,   args:["valuesMatchTrue", "valuesMatchFalse"],                    fn: function(val, {valuesMatchTrue=['true','yes'], valuesMatchFalse=['false','no']} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "boolean").fn(v,{valuesMatchTrue,valuesMatchFalse});});} },
    { from:"array.id",        to:"array.boolean",   lossy: true,   args:["typeId", "valuesMatchTrue", "valuesMatchFalse"],          fn: function(val, {typeId, valuesMatchTrue=['true','yes'], valuesMatchFalse=['false','no']} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "boolean").fn(DataMigration.getDataDisplayValue(v, typeId), {valuesMatchTrue,valuesMatchFalse});});} },
    { from:"array.number",    to:"array.boolean",   lossy: true,   args:["cutOff"],                                                 fn: function(val, {cutOff = 0} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("number", "boolean").fn(v,{cutOff});});} },
    { from:"array.date",      to:"array.boolean",   lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("date", "boolean").fn(v);});} },
    { from:"array.datetime",  to:"array.boolean",   lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("datetime", "boolean").fn(v);});} },
    { from:"array.event",     to:"array.boolean",   lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return _.compact(val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("event", "boolean").fn(v);}));} },
    { from:"array.file",      to:"array.boolean",   lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("file", "boolean").fn(v, {orgId});});} },
    { from:"array.position",  to:"array.boolean",   lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("position", "boolean").fn(v);});} },
    { from:"string",          to:"array.number",    lossy: false,  args:["joint"],                                                  fn: function(val, {joint = ","} = {}){return (val && val.split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "number").fn(v.trim());})) || [];} },
    { from:"id",              to:"array.number",    lossy: true,   args:["typeId", "joint"],                                        fn: function(val, {typeId, joint = ","} = {}){return DataMigration.getDataDisplayValue(val, typeId).split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "number").fn(v.trim());});;} },
    { from:"boolean",         to:"array.number",    lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("boolean", "number").fn(val)]} },
    { from:"number",          to:"array.number",    lossy: true,   args:[],                                                         fn: arrayfy },
    { from:"date",            to:"array.number",    lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("date", "number").fn(val)]} },
    { from:"datetime",        to:"array.number",    lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("datetime", "number").fn(val)]} },
    { from:"event",           to:"array.number",    lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("event", "number").fn(val)]} },
    { from:"file",            to:"array.number",    lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val != null && val.url) return [DataMigration.getConverterDefinition("file", "number").fn(val, {orgId})];} },
    { from:"position",        to:"array.number",    lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.string",    to:"array.number",    lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "number").fn(v);});} },
    { from:"array.id",        to:"array.number",    lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "number").fn(DataMigration.getDataDisplayValue(v, typeId));});} },
    { from:"array.boolean",   to:"array.number",    lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("boolean", "number").fn(v);});} },
    { from:"array.date",      to:"array.number",    lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("date", "number").fn(v);});} },
    { from:"array.datetime",  to:"array.number",    lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("datetime", "number").fn(v);});} },
    { from:"array.event",     to:"array.number",    lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("event", "number").fn(v);});} },
    { from:"array.file",      to:"array.number",    lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("file", "number").fn(v, {orgId});});} },
    { from:"array.position",  to:"array.number",    lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"string",          to:"array.date",      lossy: true,   args:["joint"],                                                  fn: function(val, {joint = ","} = {}){return (val && val.split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "date").fn(v.trim());})) || [];} },
    { from:"id",              to:"array.date",      lossy: true,   args:["typeId", "joint"],                                        fn: function(val, {typeId, joint = ","} = {}){return DataMigration.getDataDisplayValue(val, typeId).split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "date").fn(v.trim());});} },
    { from:"boolean",         to:"array.date",      lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("boolean", "date").fn(val)]} },
    { from:"number",          to:"array.date",      lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("number", "date").fn(val)]} },
    { from:"date",            to:"array.date",      lossy: false,  args:[],                                                         fn: arrayfy },
    { from:"datetime",        to:"array.date",      lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("datetime", "date").fn(val)]} },
    { from:"event",           to:"array.date",      lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("event", "date").fn(val)]} },
    { from:"file",            to:"array.date",      lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val != null && val.url) return [DataMigration.getConverterDefinition("file", "date").fn(val, {orgId})];} },
    { from:"position",        to:"array.date",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.string",    to:"array.date",      lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "date").fn(v);});} },
    { from:"array.id",        to:"array.date",      lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "date").fn(DataMigration.getDataDisplayValue(v, typeId));});} },
    { from:"array.boolean",   to:"array.date",      lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("boolean", "date").fn(v);});} },
    { from:"array.number",    to:"array.date",      lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("number", "date").fn(v);});} },
    { from:"array.datetime",  to:"array.date",      lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("datetime", "date").fn(v);});} },
    { from:"array.event",     to:"array.date",      lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("event", "date").fn(v);});} },
    { from:"array.file",      to:"array.date",      lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("file", "date").fn(v, {orgId});});} },
    { from:"array.position",  to:"array.date",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"string",          to:"array.datetime",  lossy: true,   args:["joint"],                                                  fn: function(val, {joint = ","} = {}){return (val && val.split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "datetime").fn(v.trim());})) || [];} },
    { from:"id",              to:"array.datetime",  lossy: true,   args:["typeId", "joint"],                                        fn: function(val, {typeId, joint = ","} = {}){return DataMigration.getDataDisplayValue(val, typeId).split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "datetime").fn(v.trim());});} },
    { from:"boolean",         to:"array.datetime",  lossy: false,  args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("boolean", "datetime").fn(val)]} },
    { from:"number",          to:"array.datetime",  lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("number", "datetime").fn(val)]} },
    { from:"date",            to:"array.datetime",  lossy: false,  args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("date", "datetime").fn(val)]} },
    { from:"datetime",        to:"array.datetime",  lossy: false,  args:[],                                                         fn: arrayfy },
    { from:"event",           to:"array.datetime",  lossy: false,  args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("event", "datetime").fn(val)]} },
    { from:"file",            to:"array.datetime",  lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val != null && val.url) return [DataMigration.getConverterDefinition("file", "datetime").fn(val, {orgId})];} },
    { from:"position",        to:"array.datetime",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.string",    to:"array.datetime",  lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "datetime").fn(v);});} },
    { from:"array.id",        to:"array.datetime",  lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "datetime").fn(DataMigration.getDataDisplayValue(v, typeId));});} },
    { from:"array.boolean",   to:"array.datetime",  lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("boolean", "datetime").fn(v);});} },
    { from:"array.number",    to:"array.datetime",  lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("number", "datetime").fn(v);});} },
    { from:"array.date",      to:"array.datetime",  lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("date", "datetime").fn(v);});} },
    { from:"array.event",     to:"array.datetime",  lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("event", "datetime").fn(v);});} },
    { from:"array.file",      to:"array.datetime",  lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) {  return DataMigration.getConverterDefinition("file", "datetime").fn(v);}});} },
    { from:"array.position",  to:"array.datetime",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"string",          to:"array.event",     lossy: true,   args:["joint"],                                                  fn: function(val, {joint = ","} = {}){return (val && val.split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "event").fn(v.trim());})) || [];} },
    { from:"id",              to:"array.event",     lossy: true,   args:["typeId", "joint"],                                        fn: function(val, {typeId, joint = ","} = {}){return DataMigration.getDataDisplayValue(val, typeId).split(joint).map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "event").fn(v.trim());});} },
    { from:"boolean",         to:"array.event",     lossy: false,  args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("boolean", "event").fn(val)]} },
    { from:"number",          to:"array.event",     lossy: true,   args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("number", "event").fn(val)]} },
    { from:"date",            to:"array.event",     lossy: false,  args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("date", "event").fn(val)]} },
    { from:"datetime",        to:"array.event",     lossy: false,  args:[],                                                         fn: function(val  ){ if(val != null) return [DataMigration.getConverterDefinition("datetime", "event").fn(val)]} },
    { from:"event",           to:"array.event",     lossy: false,  args:[],                                                         fn: arrayfy },
    { from:"file",            to:"array.event",     lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val != null && val.url) return [DataMigration.getConverterDefinition("file", "event").fn(val, {orgId})];} },
    { from:"position",        to:"array.event",     lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.string",    to:"array.event",     lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "event").fn(v);});} },
    { from:"array.id",        to:"array.event",     lossy: true,   args:["typeId"],                                                 fn: function(val, {typeId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("string", "event").fn(DataMigration.getDataDisplayValue(v, typeId));});} },
    { from:"array.boolean",   to:"array.event",     lossy: true,   args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("boolean", "event").fn(v);});} },
    { from:"array.number",    to:"array.event",     lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("number", "event").fn(v);});} },
    { from:"array.date",      to:"array.event",     lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("date", "event").fn(v);});} },
    { from:"array.datetime",  to:"array.event",     lossy: false,  args:[],                                                         fn: function(val  ){if(val && val.length > 0) return val.map((v) => {if(v != null) return DataMigration.getConverterDefinition("datetime", "event").fn(v);});} },
    { from:"array.file",      to:"array.event",     lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) return val.map((v) => {if(v != null) {  return DataMigration.getConverterDefinition("file", "event").fn(v);}});} },
    { from:"array.position",  to:"array.event",     lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"string",          to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"id",              to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"boolean",         to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"number",          to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"date",            to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"datetime",        to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"event",           to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"file",            to:"array.file",      lossy: false,  args:[],                                                         fn: arrayfy },
    { from:"position",        to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.string",    to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.id",        to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.boolean",   to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.number",    to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.date",      to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.datetime",  to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.event",     to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.position",  to:"array.file",      lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"string",          to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"id",              to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"boolean",         to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"number",          to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"date",            to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"datetime",        to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"event",           to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"file",            to:"array.position",  lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){ if(val){ FileToolsServer && FileToolsServer.removeS3Document(orgId, val); } return [];} },
    { from:"position",        to:"array.position",  lossy: false,  args:[],                                                         fn: arrayfy },
    { from:"array.string",    to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.id",        to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.boolean",   to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.number",    to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.date",      to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.datetime",  to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.event",     to:"array.position",  lossy: true,   args:[],                                                         fn: emptyArray },
    { from:"array.file",      to:"array.position",  lossy: true,   args:["orgId"],                                                  fn: function(val, {orgId} = {}){if(val && val.length > 0) val.forEach((v) => {if(v != null) { FileToolsServer && FileToolsServer.removeS3Document(orgId, v); }}); return [];} },
  ],
};

if(Meteor.isClient){
  import { Template } from 'meteor/templating';
  Template.registerHelper("DataMigration", DataMigration);
}
