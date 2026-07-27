import { Meteor } from 'meteor/meteor';
import { DDP } from 'meteor/ddp-client';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Quotas } from '/imports/tools/quotas/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Tracker } from 'meteor/tracker';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/security/client/noaccess.js';
import '/imports/security/client/loginButton.js';
import '/imports/tools/client/templateImport/';
import '/imports/components/client/loadingSentence.js';
import './openAccessIntersticial.js'
// import './homebackground.js';
import './appaccess.html';

//console.log("LOAD appaccess.js");

const accessMemory = {};

// clean up access cache when the connection was disconnected
DDP.onReconnect(function(){
  _.keys(accessMemory).forEach((k)=>{
    accessMemory[k] = null;
  });
});

let lastAppId = null;
Tracker.autorun(function () {
  const appId = Router.getParam("appUrlId");
  if(lastAppId != appId){
    Meteor.callWithLock("resetAppCheck");
    lastAppId = appId || null;
  }
});

Template.checkAppAccess.onCreated(function(){
  this.currentSubAppId = null;
  this.autorun(()=>{
    const appUrlId = Router.getParam("appUrlId");
    if(this.currentSubAppId != appUrlId){
      console.log("CHECK APP OPEN SUBSCRIPTION", appUrlId);
      this.currentSubAppId = appUrlId;
        if(appUrlId) Meteor.subscribeTemplate(this, "app.openaccess", appUrlId);
    }
  });
});

async function canHaveAccess(appId){
  try{
    // 10 minutes access cache
    if(accessMemory[appId] && (new Date() - accessMemory[appId] < 600000)){
      return true;
    }else{
      const canAccess = await Meteor.callAsync("setAppCheckQuotaAllows", appId);
      // const canAccess = true; // TODO quick fix. check WHY !!!!!
      // Meteor.call("setAppCheckQuotaAllows", appId, (e,r)=>{ console.log("RESPONSE setAppCheckQuotaAllows CQA DONE", e,r, performance.now() - start); accessMemory[appId] = r && new Date() || null});
      accessMemory[appId] = canAccess && new Date() || null; // sets or resets cache of rights for a few minutes
      return canAccess;
    }
  }catch(error){
    if(error.error != 5111){ // app could not be found for this ID. This is a 404, but display is not handled here.
      processError(error, 6, {noToast: true});
    }
    return null;
  }
  return null;
}


function initCheckSubs(){
  const template = this;
  template.retry = new ReactiveVar(0);
  template.tooMany = new ReactiveVar(null);
  template.initLoading = new ReactiveVar(false);
  template.noAppExist = new ReactiveVar(false);

  // subscribe to necessary things
  template.autorun(async () => {
    const retry = template.retry.get(); //use reactivity to rerun if the user choses to
    const appId = Router.getParam("appUrlId");

    if(appId) {
      if(retry > 0) SimLog.checkpoint("APP QUOTAS retry", retry);
      // template.tooMany.set(null); // reset check in progress -> don't reset so it does not flicker the screen whenever it re-checks
      const accessGranted = await canHaveAccess(appId);

      if(accessGranted === null){ // null, an error was returned or no app exist
        template.tooMany.set(false); // do not block or it will be waiting when there's no data
        template.noAppExist.set(true);

      }else{ // else, give access if it can have acess
        template.tooMany.set(!accessGranted);
      }
      template.initLoading.set(true);
    }
    template.initLoading.set(true);
  });
}

Template.innerCheckAppAccess.onCreated(initCheckSubs);
Template.silentCheckAppAccess.onCreated(initCheckSubs);



function allowedToLoadInitSub(){
  this.autorun(() => {
    const urlid = Router.getParam("appUrlId");
    console.log("SUBSCRIBE app.view", urlid);
    if(urlid) Meteor.subscribeTemplate(this, "app.view", urlid);
  });
}

Template.allowedToLoadAppContent.onCreated(allowedToLoadInitSub);
Template.silentAllowedToLoadAppContent.onCreated(allowedToLoadInitSub);


Template.waitOnAccess.onCreated(function(){
  this.autorun(() => {
    Meteor.subscribeTemplate(this, "app.quotasWaiting", Router.getParam("appUrlId"));
  });
});



Template.waitOnAccess.events({
  'click .event_reloadPage': function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_reloadPage");
    const prevButtonContent = deactivatebutton(button);
    template.data.retry.inc(1);
    reactivatebutton(button, prevButtonContent);
  }
});
