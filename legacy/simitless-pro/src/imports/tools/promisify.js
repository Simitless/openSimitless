// import { Meteor } from 'meteor/meteor';

// code inspired from https://hackernoon.com/transforming-callbacks-into-promises-and-back-again-e274c7cf7293


// import { promisify, callbackify, methodifyAsync } from '/imports/tools/promisify.js';


export function promisify(func, context) {
  return (...args) =>
    new Promise((resolve, reject) => {
      const callback = (err, data) => err ? reject(err) : resolve(data);

      func.apply(context || this, [...args, callback]);
    });
}

export function callbackify(func, context) {
  return (...args) => { // last arg need to be a callback
    const onlyArgs = args.slice(0, args.length - 1);
    const callback = args[args.length - 1];

    func.apply(context || this, onlyArgs)
      .then(data => callback(null, data))
      .catch(err => callback(err));
  }
}


// export function methodifyAsync(func, context){
//   const callbackified = callbackify(func, context || this);
//   const methodified = (func.constructor.name === "AsyncFunction" && Meteor.wrapAsync(callbackified, context || this)) || func;
//   console.log("methodifyAsync", {isAsync: (func.constructor.name === "AsyncFunction"), func, context, methodified, callbackified});
//   return methodified;
// }
