// import { deepDiffMapper } from '/imports/tools/deepDiffMapper.js';

// based on https://stackoverflow.com/questions/8572826/generic-deep-diff-between-two-objects

const VALUE_CREATED = 'created';
const VALUE_UPDATED = 'updated';
const VALUE_DELETED = 'deleted';
const VALUE_UNCHANGED = 'unchanged';

function compareValues(value1, value2) {
  if (value1 === value2) {
    return VALUE_UNCHANGED;
  }
  if (isDate(value1) && isDate(value2) && value1.getTime() === value2.getTime()) {
    return VALUE_UNCHANGED;
  }
  if (value1 === undefined) {
    return VALUE_CREATED;
  }
  if (value2 === undefined) {
    return VALUE_DELETED;
  }
  return VALUE_UPDATED;
};
function isFunction(x) {
  return Object.prototype.toString.call(x) === '[object Function]';
};
function isArray(x) {
  return Object.prototype.toString.call(x) === '[object Array]';
};
function isDate(x) {
  return Object.prototype.toString.call(x) === '[object Date]';
};
function isObject(x) {
  return Object.prototype.toString.call(x) === '[object Object]';
};
function isValue(x) {
  return !isObject(x) && !isArray(x);
};


export function deepDiffMapper(o1, o2){
  const changeList = [];
  function map(parentField, obj1, obj2) {
    if (isFunction(obj1) || isFunction(obj2)) {
      throw 'Invalid argument. Function given, object expected.';
    }
    if (isValue(obj1) || isValue(obj2)) {
      const compare = compareValues(obj1, obj2);
      switch(compare){
        case VALUE_CREATED:
        case VALUE_UPDATED:
        case VALUE_DELETED:
          changeList.push({ operation: compare, field: parentField, valueBefore: obj1, valueAfter: obj2}); break;
        case VALUE_UNCHANGED: break;
      };
      return {
        operation: compare,
        data: obj1 === undefined ? obj2 : obj1
      };
    }

    const diff = {};
    for (let key in obj1) {
      if (isFunction(obj1[key])) continue;
      else diff[key] = map((!!parentField && parentField || '')+(parentField && parentField.length > 0  && '.')+key, obj1[key], (obj2[key] !== undefined)? obj2[key]: undefined);
    }
    for (let key in obj2) {
      if (isFunction(obj2[key]) || diff[key] !== undefined) continue;
      else diff[key] = map((!!parentField && parentField || '')+(parentField && parentField.length > 0  && '.')+key, undefined, obj2[key]);
    }
    return diff;
  };


  map('', o1, o2);
  return changeList;
};

//
// var result = deepDiffMapper.map({
//   a: 'i am unchanged',
//   b: 'i am deleted',
//   e: {
//     a: 1,
//     b: false,
//     c: null
//   },
//   f: [1, {
//     a: 'same',
//     b: [{
//       a: 'same'
//     }, {
//       d: 'delete'
//     }]
//   }],
//   g: new Date('2017.11.25')
// }, {
//   a: 'i am unchanged',
//   c: 'i am created',
//   e: {
//     a: '1',
//     b: '',
//     d: 'created'
//   },
//   f: [{
//     a: 'same',
//     b: [{
//       a: 'same'
//     }, {
//       c: 'create'
//     }]
//   }, 1],
//   g: new Date('2017.11.25')
// });
// console.log(result);
