import { Meteor } from 'meteor/meteor';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { promisify } from '/imports/tools/promisify.js';

// this can be called only once per template.
Meteor.subscribeTemplate = function(template, subscriptionName, ...args){
  // if(template.initialLoadComplete) console.log("This is a re-run. initial load Variable already activated.");
  template.initialLoadComplete = template.initialLoadComplete || new ReactiveVar(false);
  template.subscription = template.subscribe(subscriptionName, ...args);

  // run it once when subscription is ready then stop observing and stay on 'true'
  template.autorun((computation)=>{
    const ready = template.subscription.ready();
    // console.log(template.view.name.replace('Template.', ''), "isReady?", ready, template.initialLoadComplete.get(), template);
    if(ready){
      // add a delay to give time to the app to organize the data before trying to accesss it
      Meteor.setTimeout(()=>{
        template.initialLoadComplete.set(true);
      },500);
      computation.stop();
    }
  });
}

Meteor.oldCall = Meteor.call;

Meteor.call = function call(...args){
  // const start = performance.now();
  // console.log("METEOR.CALL before", args[0], performance.now() - start);
  if(Meteor.enableDebugCall) debugger;
  const fnName = args.shift();
  const oldCallback = (typeof args[args.length -1] == 'function')? args.pop(): null;
  const newCallback = oldCallback && async function(error, result){
    // console.log("METEOR.CALL callback start", fnName, performance.now() - start, result, oldCallback);
    const retVal = await oldCallback(error, result);
    // console.log("METEOR.CALL callback done", fnName, performance.now() - start, retVal);
    return retVal;
  };
  Meteor.apply(fnName, args, {
    onResultReceived: newCallback,
    // returnStubValue: true,
  });
  //////// Meteor.oldCall(...args);
  // console.log("METEOR.CALL after", fnName, performance.now() - start, args);
}


Meteor.callAsync = promisify(Meteor.call);
// Meteor.applyAsync = promisify(Meteor.apply);
