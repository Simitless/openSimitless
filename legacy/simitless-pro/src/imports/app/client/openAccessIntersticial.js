import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Tracker } from 'meteor/tracker';
import { Random } from 'meteor/random';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import delay from '/imports/tools/delay.js';
import './openAccessIntersticial.html';

//console.log("LOAD openAccessIntersticial.js");

const forms = new ReactiveVar([]);
const currentFormShowing = new ReactiveVar(null);

Tracker.autorun(()=>{
  const formsArray = forms.get();
  if(formsArray.length > 0){
    currentFormShowing.set(formsArray[0]);
  }else{
    currentFormShowing.set(null);
  }
});

Template.openAccessIntersticial.onCreated(function(){
  this.formId = "pwint"+Random.id();
  forms.push(this.formId);
});

Template.openAccessIntersticial.helpers({
  currentForm: ()=>{
    return currentFormShowing.get();
  }
});

Template.openAccessIntersticial.onDestroyed(function(){
  forms.pull(this.loaderId);
});

Template.openAccessIntersticial.events({
  'submit .event_accessOpenApp': async function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_accessOpenApp button.target_submitButton");
    const prevButtonContent = deactivatebutton(button);
    try{
      if(await Meteor.callWithLockAsync("guestsGainAccess", template.data.app._id, {
          pass: event.currentTarget.passph && event.currentTarget.passph.value,
          name: event.currentTarget.passName && event.currentTarget.passName.value,
          phone: event.currentTarget.passPhone && event.currentTarget.passPhone.value,
          email: event.currentTarget.passEmail && event.currentTarget.passEmail.value
        })
      ){
        // toast success
        console.log("ACCESS SUCCESS");
      }else{
        // toast error
        console.log("ACCESS ERROR");
      }
      await delay(1000);
    }catch(error){
      processError(error);
    }
    reactivatebutton(button, prevButtonContent);
  }
});
