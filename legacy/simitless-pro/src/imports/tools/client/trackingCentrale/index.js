import { Meteor } from 'meteor/meteor';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import { Blaze } from 'meteor/blaze';
import { getCurrentPosition, makeStorablePosition, geolocationOptions } from '/imports/tools/client/getCurrentPosition.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Router } from '/imports/router/';
import { Applications } from '/imports/database/collections/applications.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './positionTrackingButton.js';

//console.log("LOAD trackingCentrale/index.js");

const PositionTrackingCentrale = { // import { PositionTrackingCentrale } from '/imports/tools/client/trackingCentrale.js';
  currentTracking: new ReactiveVar(null),
  lastTrackTime: new ReactiveVar(null),
  registerTracker: function(appId, typeId, parentId, field, frequency){
    PositionTrackingCentrale.currentTracking.set({appId, typeId, parentId, field, frequency, path: Router.getPath()})
  },
  stopTracker: function(){
    PositionTrackingCentrale.currentTracking.set(null);
  },
  currentDataRecord: ()=>{
    const currentTracking = PositionTrackingCentrale.currentTracking.get();
    return DataManager.getCollection(currentTracking.typeId).findOne({_id: currentTracking.parentId});
  },
  transmissionOngoing: new ReactiveVar(false),
  reopenRecord: ()=>{
    if(PositionTrackingCentrale.currentTracking && PositionTrackingCentrale.currentTracking.getFromObject('path')){
      Router.go(PositionTrackingCentrale.currentTracking.getFromObject('path'));
    }
  }
}

let locationWatchId = null;
let subscriptionHandle = null;
let lockFieldId = null;
let lockPageHandle = null;
let wakelock = null;


//stop tracking when navigating away from app
Tracker.autorun(function () {
  const appId = Applications.currentId()
  const currentTrackingAppId = PositionTrackingCentrale.currentTracking.getFromObject('appId');
  if(currentTrackingAppId && appId != currentTrackingAppId){
    PositionTrackingCentrale.currentTracking.set(null);
  }
});

Tracker.autorun(async function () {
  const currentTracking = PositionTrackingCentrale.currentTracking.get();
  if(locationWatchId){ // clear previous or switch off anyway
    if (!("geolocation" in navigator)) {
  		throw new Error('geolocation api not supported');
  	}else{
      navigator.geolocation.clearWatch(locationWatchId);
      locationWatchId = null;
    }
  }
  if(subscriptionHandle){
    subscriptionHandle.stop();
    subscriptionHandle = null;
  }
  if(lockFieldId) unlockField({currentTarget: {id: lockFieldId}}); //field unlocking,
  if(lockPageHandle) Meteor.unlockClosing(lockPageHandle); //page unlock

  if(currentTracking){ // switch trakcing onon
    // console.log("POSITION TRACKING ON", currentTracking);
    subscriptionHandle = Meteor.subscribe('data.display', currentTracking.typeId, currentTracking.parentId);
    lockFieldId = 'input_'+currentTracking.parentId+'_'+currentTracking.field+'_edit';
    lockField({currentTarget: {id: lockFieldId}}); //lock field
    lockPageHandle = Meteor.lockClosing(); //page locking

    const ensureDataTypeCreationOnClient = DataManager.getCollection(currentTracking.typeId); // https://github.com/meteor/meteor/issues/3025

    const updatePosition = _.throttle(async (geoloc)=>{
      console.log("update tracking position", geoloc);
      PositionTrackingCentrale.transmissionOngoing.set(true);
      try{ // update in DB
        await Meteor.callWithLockAsync("updateData", "MCUD16", currentTracking.typeId, currentTracking.parentId, currentTracking.field, makeStorablePosition(geoloc.coords));
        PositionTrackingCentrale.lastTrackTime.set(new Date().toISOString()); // log time
      }catch(error){
        if(processError(error,541)) PositionTrackingCentrale.stopTracker();
      }
      Meteor.setTimeout(()=>{
        PositionTrackingCentrale.transmissionOngoing.set(false);
      }, 3000);
    }, Math.round(currentTracking.frequency*60000)); //1000 // 60000s = 1 minute, minimum frequency - throttle speed of tracking to preserve servers

    try{ // attempt a wakelock reqeust if it exists
      if (!('geolocation' in navigator)) {
    		throw new Error('geolocation api not supported');
    	}else{
        navigator.geolocation.getCurrentPosition(updatePosition, processErrorLoc(631), geolocationOptions) // initial execution, before launch of interval
        locationWatchId = navigator.geolocation.watchPosition(updatePosition, processErrorLoc(630), geolocationOptions); // tracking enabled
      }

      if('wakeLock' in navigator){
        wakelock = await navigator.wakeLock.request('screen');
      }
    }catch(err){
      console.warn(`${err.name}, ${err.message}`); // may not be supported, log in console and ignore reporting
    }

  }else{ // switch tracking off
    if(wakelock && wakelock.release){
      // console.log("POSITION TRACKING OFF", currentTracking);
      wakelock.release();
      wakelock = null;
    }
  }
});


global.PositionTrackingCentrale = PositionTrackingCentrale;

Template.registerHelper('PositionTrackingCentrale', function(){
  return PositionTrackingCentrale;
});

// #ptrPlaceholder in main layout <- load template in that manually as the library is not reactive and we should not overload with random detection systems
Blaze.renderWithData(Template.positionTrackingButton, {}, document.getElementById("ptrPlaceholder"))

export { PositionTrackingCentrale };
