import { ReactiveVar } from 'meteor/reactive-var';

//based on https://github.com/gwendall/meteor-reactive-var-methods/blob/master/lib.js - MIT
ReactiveVar.prototype.push = function(value) {
  let array = this.curValue;
  if (!_.isArray(array)) array = (!!array && array !== false)? [array] : [];
  if(_.isArray(value)) array.push(...value);
  else array.push(value);
  this.set(array);
};

ReactiveVar.prototype.addToSet = function(value) {
  let array = this.curValue;
  if (!_.isArray(array)) array = (!!array && array !== false)? [array] : [];
  if(_.isArray(value)) array.push(...value);
  else array.push(value);
  this.set(_.unique(array));
};

ReactiveVar.prototype.pull = function(value) {
  let array = this.curValue;
  if (!_.isArray(array)) array = (!!array && array !== false)? [array] : [];
  array = (_.isArray(value))?  _.difference(array, value): _.without(array, value);

  this.set(array);
};

ReactiveVar.prototype.hasValue = function(value) {
  return _.contains(this.get(), value);
};

ReactiveVar.prototype.pullIndex = function(index) {
  let array = this.curValue;
  if (_.isArray(array) && _.isNumber(index) && array.length > index){
    const valueRemoved = array.splice(index, 1);
    this.set(array);
    return valueRemoved;
  }
};

ReactiveVar.prototype.length = function() {
  let object = this.get(); // reactive access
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
};


// NOT WORKING?!?
// ReactiveVar.prototype.pullOne = function(value) {
//   var array = this.curValue;
//   if (!_.isArray(array)) array = (!!array)? [array] : [];
//   ((_.isArray(value))?  value: [value]).forEach((v)=>{
//     const i = _.findIndex(array, v); // find first index
//     if(~i){ // if index is valid
//       array.splice(i,1); // remove fram array
//     }
//   });
//   this.set(array); // set for reactivity
// };

ReactiveVar.prototype.toggleInArray = function(value) { // changed the name here as it conflicts with the next util
  var array = this.curValue;
  if (!_.isArray(array)) array = (!!array)? [array] : [];
  if (_.contains(array, value)) {
    this.pull(value);
  } else {
    this.push(value);
  }
};

// based on https://github.com/dferber90/meteor-reactive-var-toggle/blob/master/toggle.js - MIT
ReactiveVar.prototype.toggle = function () {
  if (typeof this.curValue !== 'boolean')
    // value is not boolean
    throw new Error('Cannot toggle non-boolean value');

  this.curValue = !this.curValue;
  this.dep.changed();
};

// based on https://github.com/dferber90/meteor-reactive-var-toggle/blob/master/toggle.js - MIT
ReactiveVar.prototype.toggleId = function (truthyValue) {
  if(this.curValue == truthyValue) this.curValue = null;
  else this.curValue = truthyValue;
  this.dep.changed();
};

// based on https://github.com/dolgarev/meteor-reactivevar-unset/blob/master/unset.js - MIT
ReactiveVar.prototype.unset = function() {
  this.set(void 0);
};

//based on https://github.com/dolgarev/meteor-reactivevar-getonce/blob/master/getonce.js - MIT
ReactiveVar.prototype.getOnce = function() {
  var v = this.get();
  return this.set(void 0), v;
};


//based on https://github.com/dolgarev/meteor-reactive-var-increment-and-decrement - MIT
ReactiveVar.prototype.inc = function(step, reactive) {
  step = step === void 0 ? 1 : (step ^ (step >> 31)) - (step >> 31);
  var val = reactive ? this.get() : this.curValue;
  return this.set(val + step);
};


ReactiveVar.prototype.dec = function(step, reactive) {
  step = step === void 0 ? 1 : (step ^ (step >> 31)) - (step >> 31);
  var val = reactive ? this.get() : this.curValue;
  return this.set(val - step);
};


// own additional methods
ReactiveVar.prototype.setInObject = function(value) {
  var object = this.curValue;
  if (!_.isObject(object)) object = {}; // TODO should previous value be really erased?
  this.set(_.extend(object, value));
};

ReactiveVar.prototype.deleteInObject = function(value) {
  var object = this.curValue;
  if (!_.isObject(object)) object = {}; // TODO should previous value be really erased?
  if (_.isArray(value)){
    value.forEach((v)=>{
      if (!_.isNull(object[v]) && !_.isUndefined(object[v]))
        delete object[v];
    });
  }else{
    if (!_.isNull(object[value]) && !_.isUndefined(object[value]))
      delete object[value];
  }
  this.set(object);
};

ReactiveVar.prototype.getFromObject = function(value) { // either field name or array of them, first level only
  var object = this.get();
  if(object){
    if (_.isArray(value)){
      return _.pick(object, ...value);
    }else{
      return object[value];
    }
  }
};

ReactiveVar.prototype.toggleInObject = function(value) {
  var object = this.curValue;
  if (!_.isObject(object)) object = {}; // TODO should previous value be really erased?
  if (_.isArray(value)){
    this.set(_.extend(object, ...(value.map((v)=>{
      return {[v]: !object[v]};
    }))));
  }else{
    // console.log("toggle in object", value, object[value], !object[value], {[value]: !object[value]});
    this.set(_.extend(object, {[value]: !object[value]}));
  }
};

ReactiveVar.prototype.isEqual = function(value){
  return _.isEqual(this.get(), value);
}


export { ReactiveVar };
