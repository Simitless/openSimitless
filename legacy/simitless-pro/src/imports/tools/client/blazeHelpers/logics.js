import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { Session } from 'meteor/session'

Template.registerHelper("Meteor", () => Meteor);
Template.registerHelper("instance", () => Template.instance());
Template.registerHelper("Session", () => Session);
Template.registerHelper("JSON", () => JSON);

Template.registerHelper("log", function(message, ...args){
  if(Meteor.isDevelopment){
    const argsOnly = _.clone(args); // copy args, remove Spacebars.kw object
    argsOnly.splice(-1);
    console.log("LOG "+message, argsOnly, {context: this, hash: args[args.length-1].hash, arguments: arguments, args: args, stack: new Error().stack.split('\n')});
  }
  return "";
});

Template.registerHelper("isFalsy", value => !value);
Template.registerHelper("isTruthy", value => !!value);
Template.registerHelper("isNull", value => { return _.isNull(value) || _.isUndefined(value); });
Template.registerHelper("exists", function (value) { return !(typeof value == "undefined" || value === null);});
Template.registerHelper("moreThan", function (value1, value2) { return value1 > value2;});
Template.registerHelper("lessThan", function (value1, value2) { return value1 < value2;});
Template.registerHelper("between", function (value1, value2, value3) { return (value2 < value1 && value1 < value3) || (value2 > value1 && value1 > value3);});


Template.registerHelper("reverse", function (array) {
  if(_.isArray(array)){
    return array.reverse();
  }
});

Template.registerHelper("sort", function (array, field, order) {
    if(order == 'desc' || order ==-1 || order =='d' || order == '>')
      return _.sortBy(array, field).reverse();
    else
      return _.sortBy(array, field);
});

Template.registerHelper("sum", function (...args) {
    let total = 0;
    for (let i = 0; i < args.length-1; i++) {
      if(args[i] && TypeCheck.isNumber(args[i]))
        total += parseFloat(args[i]);
    }
    return total;
});

Template.registerHelper("concat", function (...args) {
    let result = "";
    for (let i = 0; i < args.length-1; i++) {
      if(args[i])
        result += args[i];
    }
    return result;
});

Template.registerHelper("sub", function (...args) {
    let total = args[0];
    for (let i = 1; i < args.length-1; i++) {
        total -= args[i];
    }
    return total;
});

Template.registerHelper("div", (value, by) => value / by);
Template.registerHelper("mult", (value, by) => value * by);

Template.registerHelper("round", function(value, precision){
  const mult = Math.pow(10, _.isNumber(precision) && precision || 0);
  return Math.round(value*mult)/mult;
});

Template.registerHelper("ceil", function(value){ return Math.ceil(value); });
Template.registerHelper("floor", function(value){ return Math.floor(value); });

Template.registerHelper("min", function (...args) {
  const array = [];
  for(let i=0; i < args.length; i++){
    if(_.isNumber(args[i]))
      array.push(args[i]);
  }
  return Math.min(...array);
});

Template.registerHelper("max", function (...args) {
  const array = [];
  for(let i=0; i < args.length; i++){
    if(_.isNumber(args[i]))
      array.push(args[i]);
  }
  return Math.max(...array);
});

Template.registerHelper("modulo", function(value, modulo){ return value % modulo; });
Template.registerHelper("not", function (arg) { return !arg; });

Template.registerHelper("either", function (...args) {
  for (let i = 0; i < args.length-1; i++) {
    if(args[i]) return args[i];
  }
  return args[args.length-2]; // the last value of arg would be the objec with hash, we don't want to return it
});

Template.registerHelper("both", function (...args){
    if(args && _.isObject(args[args.length-1]) && _.isObject(args[args.length-1].hash)) args.pop(); // remove context object of blaze if it is there
    for (let i = 0; i < args.length-1; i++) {
      if(!args[i]) return false;
    }
    return args[args.length-1]; // the last value of arg would be the object with hash, we don't want to return it
  }
);

Template.registerHelper("lengthOf", function(object){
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
});


Template.registerHelper("equalValue", function (value1, value2) { return value1 == value2; });

Template.registerHelper("containsValue", function (array, value) {
    if (array && array.length)
      return !!~array.indexOf(value);
    else return false;
});

Template.registerHelper("containsValueWithin", function (arrayOfObjects, field, value) {
    if (arrayOfObjects && array.length > 0){
      for (let obj of arrayOfObjects) {
        if(obj && obj[field] && obj[field] == value){
          return true;
        }
      }
    }else return false;
});

Template.registerHelper("containsBlankValueWithin", function (arrayOfObjects, field) {
  if (arrayOfObjects && arrayOfObjects.length > 0){
    for (let obj of arrayOfObjects) {
      if(obj && s.isBlank(obj[field])){
        return true;
      }
    }
  }else return false;
});

//checks if a array has values or if object has keys
Template.registerHelper("has", function (object, minLength) { // hasMoreThan value
  const ml = (_.isNumber(minLength) && minLength) || 0; // need to check if value is a number as registered helper always have a system-provided last argument (should be an object) so value would not be undefined
  if(!object)
    return false;
  else{
    if(object.length){
      return (object.length > ml );
    }else if(object && object.count){
      const objcount = object.count();
      if(objcount)
        return objcount > ml;
    }else{
      const keys = _.keys(object);
      if(keys && keys.length){
        return (keys.length > ml );
      }
    }
  }

  return false;
});

Template.registerHelper("hasValue", function(str){ return !s.isBlank(str); });

Template.registerHelper("lastItem", function (array) {
  if(array && array.length > 0) return array[array.length - 1];
  else if(array && _.isFunction(array.count) && array.count() > 0){ const a = array.fetch(); return a[a.length - 1]; }
});

Template.registerHelper("firstItem", function (array) {
  if(array && array.length > 0) return array[0];
  else if(array && _.isFunction(array.count) && array.count() > 0) array.fetch()[0];
});

Template.registerHelper("nthItem", function (array, index) {
  if(array && array.length > index) return array[index];
  else if(array && _.isFunction(array.count) && array.count() > index) array.fetch()[index]
});

//valueFrom, fieldVal
Template.registerHelper("valFrom", function (object, field) { if(object) return object[field]; });
Template.registerHelper("mapField", function (array, field) { if(array && array.length > 0) return array.map((object)=>{ return object[field]}); else return []; });
Template.registerHelper("hasField", function (object, field) { return field in object; });
Template.registerHelper("findWhere", function(list, field, value){ return _.findWhere(list, {[field]: value}); });


Template.registerHelper("joinArray", function(array, joinVal) { if(array && array.length > 0) return array.join(joinVal); });

Template.registerHelper("makeObject", function(){
  const args = arguments;
  return args && args.length && args.length > 0 && args[args.length-1] && args[args.length-1].hash || {}; //hash
});

Template.registerHelper("extend", function(...args){ return _.extend({},...args); });

Template.registerHelper("makeArray", function (...args) {
  const array = [];
  for(let i=0; i < args.length-1; i++){
    array.push(args[i]);
  }
  return array;
});

Template.registerHelper("getCount", function(name) { if(name) return Counter.get(name); });

Template.registerHelper("ifThenValue", function(condition, valTrue = null, valFalse = null){
  return condition? valTrue: valFalse;
});


Template.registerHelper("maxNum", function(max){
  if(!(_.isNull(max) || _.isUndefined(max)) && _.isNumber(max) && max <= Number.MAX_SAFE_INTEGER ){
    return max;
  }else{
    return Number.MAX_SAFE_INTEGER;
  }
});

Template.registerHelper("minNum", function(min){
  if(!(_.isNull(min) || _.isUndefined(min)) && _.isNumber(min) && min >= Number.MIN_SAFE_INTEGER ){
    return min;
  }else{
    return Number.MIN_SAFE_INTEGER;
  }
});
