//preventClosing
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { rateLimit } from '/imports/security/functionRateLimit.js';
import { Tracker } from 'meteor/tracker';
import { EditLocks } from '/imports/database/collections/editlocks.js';
import { promisify } from '/imports/tools/promisify.js';

Meteor.startup(function () {
  const isSaving = new ReactiveVar(false);
  const isEditing = new ReactiveVar(false);
  const forceLocks = new ReactiveVar([]);
  let lastLockHandle = 0;
  Meteor.setSavingState = rateLimit(function(saving){ isSaving.set(saving); }, 100);
  Meteor.setEditingState = rateLimit(function(editing){ isEditing.set(editing); }, 100);
  Meteor.getSavingState = function(){return isSaving.get();}
  Meteor.getEditingState = function(){return isEditing.get();}

  Meteor.lockClosing = function(){lastLockHandle++; forceLocks.addToSet(lastLockHandle); return lastLockHandle;};
  Meteor.unlockClosing = function(lockHandle){ forceLocks.pull(lockHandle);};
  Meteor.isLockedClosing = function(lockHandle){ if(lockHandle) forceLocks.hasValue(lockHandle); else forceLocks.length() > 0};

  Meteor.callWithLock = function(...args){
    Meteor.setSavingState(true);
    const callback = (_.isFunction(args[args.length-1]))? args.pop(): null;
    Meteor.call(...args, function(error, result){
      Meteor.setSavingState(false);
      if(callback) callback(error, result);
    });
  }

  // Meteor.callWithLock = function(...args){
  //   const start = performance.now();
  //   Meteor.setSavingState(true);
  //   const callback = (_.isFunction(args[args.length-1]))? args.pop(): null;
  //   const fnName = args.shift();
  //   console.log("CALL-pre", fnName, performance.now() - start);
  //   Meteor.apply(fnName, args, {
  //     onResultReceived: async function(error, result){
  //       console.log("CALL-post", fnName, performance.now() - start, error, result);
  //       try{
  //         if(callback) await callback(error, result);
  //       }catch(error){
  //         console.error(error); // TODO processError
  //       }
  //       Meteor.setSavingState(false);
  //     },
  //     // returnStubValue: true,
  //   });
  // }
  Meteor.callWithLockAsync = promisify(Meteor.callWithLock);

  const lockingFunction = function(){
    console.log("prevent closing, ongoing operations", {isSaving: isSaving.get(), isEditing: isEditing.get(), locks: forceLocks.get() });
    return true;
  };

  window.onpagehide = () => {
    console.log("TODO CLEAR USER FIELD LOCKS");
  };

  Tracker.autorun(function(){
    //TODO could clean up editlocks here before closing, to lighten up server load detecting it
    if(isSaving.get() || isEditing.get() || forceLocks.length() > 0){
      window.addEventListener('beforeunload', lockingFunction); // Enable navigation prompt
      // window.onbeforeunload = lockingFunction; // old syntax
    }else{
      window.removeEventListener('beforeunload', lockingFunction); // Remove navigation prompt
      // window.onbeforeunload = null;  // old syntax
    }
  });

  const userId = Meteor.userId();
  Tracker.autorun(function(){
    isEditing.set(!!EditLocks.findOne({userId})); //{fields: {_id: 1}}
    // console.log("EDIT LOCK", EditLocks.findOne({userId}));
  });
});




//TODO some methods are not finished tooling
// Meteor.setSavingState
//
// updateSetting
// updateOrder
// addSetting
// removeSetting
//
