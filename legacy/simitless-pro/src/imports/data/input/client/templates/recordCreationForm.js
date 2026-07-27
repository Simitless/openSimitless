import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { ReactiveDict } from 'meteor/reactive-dict';
import { Types } from '/imports/database/collections/types.js';
// import { FilterTools } from '/imports/data/input/filterTools.js';
// import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';

import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';


import '/imports/tools/client/templateImport/';

import './recordCreationForm.html';

Template.recordCreationForm.onCreated(function(){
  this.formValues = new ReactiveDict();
  this.formTypes = new ReactiveVar([]);
  this.formFilled = new ReactiveVar(false);
  // console.log("recordCreationForm", this);

  // this.autorun(()=>{console.log("VALUE CHANGED", this.formValues.all());});

  this.autorun(()=>{
    const context = Template.currentData();
    if(context && context.presetValues){
      const keys = _.keys(context.presetValues);
      for (let i = 0; i < keys.length; i++) {
        this.formValues.set(keys[i], context.presetValues[keys[i]]);
      }
    }
  });

  this.autorun(()=>{
    const context = Template.currentData();
    const type = context.type;
    const formFields = [];
    Types.getSub(type).forEach((subType)=>{
      if(subType && subType.req
        || subType._id == type.auto.title
        || subType._id == type.auto.eventdate){
        formFields.push(subType);
      }
    });
    this.formTypes.set(formFields);
  });

  this.autorun(()=>{
    const context = Template.currentData();
    const type = context.type;
    const fieldTypes = this.formTypes.get();
    let filled = true;
    for (let i = 0; i < fieldTypes.length; i++) {
      const subType = fieldTypes[i];
      if((subType.req || subType._id == type.auto.eventdate) && !this.formValues.get(subType._id)){
        filled = false;
        break; // no need to conntinue checking other fields
      }
    }
    this.formFilled.set(filled);
  });

});

Template.recordCreationForm.helpers({
  hasCloseFunction: ()=>{
    return (typeof Template.instance().data.close) === "function";
  },
  kickbackValue: (fieldId)=>{
    const instance = Template.instance();
    return { update: (newValue) => { instance.formValues.set(fieldId, newValue); } }
  },
});

Template.recordCreationForm.onRendered(function(){
  this.$('.event_dataValue').first().focus();
});

Template.recordCreationForm.events({
  'click .event_closePopup': function(event, template){
    stopEvent(event, template, this);
    (typeof template.data.close) === "function" && template.data.close();
  },
  'submit .event_createEvent': async function(event, template){
    stopEvent(event, template, this);
    if (template.formFilled.get){
       const button = template.$(".target_createEventButton");
       const prevButtonContent = deactivatebutton(button);

       // await import('/imports/data/input/client/methodsData.js');
       Meteor.callWithLock("insertNewData", template.data.parentId || null, template.data.type._id, template.formValues.all(), (error, result) => { //parentId,typeid,field, newvalue = null
         reactivatebutton(button, prevButtonContent);
         if(!processError(error, 468) && result){
           (typeof template.data.close) === "function" && template.data.close();
           goToEditRecord({
             app: template.data.app,
             type: template.data.type,
             dataId: result,
             mode: 'edit',
             tab: template.data.type.tab ? template.data.type._id: null,
           });
         }
       });
    }
  },
});
