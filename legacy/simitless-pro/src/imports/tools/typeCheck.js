
export const TypeCheck = { // import { TypeCheck } from '/imports/tools/typeCheck.js';
  isNumber: function(value){ //TypeCheck.isNumber(value)
    return !Array.isArray( value ) && (value - parseFloat( value ) + 1) >= 0; // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side.
  },
  isArray: function( value ) {
    return !_.isNull(value) && !_.isUndefined(value) && _.isArray(value);
    // return toString.call(value) === "[object Array]";
    //http://perfectionkills.com/instanceof-considered-harmful-or-how-to-write-a-robust-isarray/
    //http://stackoverflow.com/questions/767486/how-do-you-check-if-a-variable-is-an-array-in-javascript
  },
  isObject: function( value ) {
    return !_.isNull(value) && !_.isUndefined(value) && _.isObject(value);
    // return toString.call(value) === "[object Array]";
  },
  isDate: function (value){
    return value && _.isString(value) && /^\d{4}-\d{2}-\d{2}/i.test(value);
  },
  isDateTime: function(value){
    return value && _.isString(value) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}.\d{3}Z/i.test(value);
  },
  isUrl: function(value){
    return value && _.isString(value) && (value.startsWith("http://") || value.startsWith("https://"));
  }
}


if(Meteor.isClient){
  Template.registerHelper("TypeCheck", function (value) { return TypeCheck });
}
