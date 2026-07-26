
// console.log('init underscore from '+ global._.VERSION);

// if(Meteor.isServer){ // client size already loaded from npm
  import underscore from 'underscore';
  import underscoreString from "underscore.string";

  global._ = underscore;
  global.s = underscoreString;

  global._.LOADEDFROM = 'npm'; // keep track where from it is loaded
// }else{
//   global._.LOADEDFROM = 'cdn';
// }

// https://stackoverflow.com/questions/14058193/remove-empty-properties-falsy-values-from-object-with-underscore-js
global._.mixin({
  compactObject: function(o){
    global._.each(o, function(v, k) {
      if(!v) { delete o[k]; }
    });
    return o;
  },
  uniqueInObjectAttributes: function(object){
    const newObject = {};
    global._.each(object, function(value, key) {
      newObject[key] = _.unique(value);
    });
    return newObject;
  },
  combine(arrayOfArrays) {
     if (arrayOfArrays.length == 1) {
       return arrayOfArrays[0].map(v => [v]);
     } else {
       const result = [];
       const nextLevel = _.combine(arrayOfArrays.slice(1));
       for (let i = 0; i < nextLevel.length; i++) {
         for (let j = 0; j < arrayOfArrays[0].length; j++) {
           const combination = [arrayOfArrays[0][j]]
           for (let l = 0; l < nextLevel[i].length; l++) {
             combination.push(nextLevel[i][l]);
           }
           result.push(combination);
         }
       }
       return result;
     }
   },
  chunk: function(items, n) {
      return _.values(_.groupBy(items, function(item, i) {
          return Math.floor(i % n);
      }));
  },
  join: function(array, joint){
    if(_.isArray(array)){
      return array.join(joint);
    }else return array;
  },
  ensureArray: function(value){
    return (_.isArray(value))? value : ((_.isNull(value) || _.isUndefined(value))? []: [value]);
  },
  expiringHasher: function(ttl = 15){ // ttl in minutes
    return (...args)=>{
      const time = Math.floor(Date.now()/(1000*60*ttl));
      return args.join('')+time;
    }
  },
  // each: function(obj, iterator, context){
  //
  // }
});

global.s.stripAddress = function(email){
  if(s.contains(email, '<'))
    return email.split('<')[1].split('>')[0]
  else if(s.contains(email, '<'))
    return email.split('[')[1].split(']')[0]
  else
    return email;
}

global.s.suffixIfNotNull = function(value, suffix){
  if(s.isBlank(value)) return null;
  else{
    return value + suffix;
  }
}


global.s.pruneSentence = function(text, number, suffix){
  let index = -1;
  const endOfSentence = /[.?!]/;
  const space = /\s/;

  if(number < text.length){
    for(let i = 0; i < number; i++) {
      if(endOfSentence.test(text[i])){
        const newIndex = i+1;
        if(text.length <= newIndex || (text.length > newIndex && space.test(text[i+1]))){
          index = newIndex;
        }
      }
    }
  }

  if(index >= 0 && index < text.length){
    return text.substr(0, index) + ' ' + suffix;
  }else return text;
}

exports._ = global._;
exports.s = global.s;

if(Meteor.isClient){
  import { Template } from 'meteor/templating';

  Template.registerHelper("_", function (value) {
    return global._;
  });

  Template.registerHelper("s", function (value) {
    return global.s;
  });
}

// console.log('underscore ready', {_: global._ && global._.VERSION, s: global.s && global.s.VERSION}, 'from ', global._.LOADEDFROM);
