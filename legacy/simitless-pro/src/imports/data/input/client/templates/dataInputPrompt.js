import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import './dataInputPrompt.html';

//console.log("LOAD dataInputPrompt.js");

// app: context.app,
// type: context.column,
// callbacks: ()=>{
//   return {
//     save: (value)=>{
//     },
//     isValid: (value) =>{
//     },
//   };
// },

Template.dataInputPrompt.onCreated(function(){
  this.newValue = new ReactiveVar();
  this.isValid = new ReactiveVar(this.data.callbacks.isValid());
  this.showValues = new ReactiveVar(false);
  this.numValuesToShow = new ReactiveVar(10);

  this.autorun(() => {
    this.isValid.set(this.data.callbacks.isValid(this.newValue.get()));
  });
});

Template.dataInputPrompt.helpers({
  getCallbacks: (instance, type)=>{
    if(SystemFields.isArrayField(type.as)){
      return {
        add: (newValue, uniqueFlag)=>{uniqueFlag ? instance.newValue.addToSet(newValue) : instance.newValue.push(newValue); console.log("add", newValue);},
        remove: (newValue)=>{ instance.newValue.pull(newValue); console.log("remove", newValue);},
        set: (newValue)=>{ instance.newValue.set(newValue); console.log("set", newValue); },
      };
    }else{
      return {
        update: (newValue)=>{ instance.newValue.set(newValue); console.log("update", newValue);}
      };
    }
  }
});

Template.dataInputPrompt.onRendered(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    Meteor.setTimeout(()=>{
      this.$('input').focus();
    }, 200);
  });
});

Template.dataInputPrompt.events({
  'click .event_applyValue': function(event, template){
    stopEvent(event, template, this);
    if(template.isValid.get()){
      template.data.close && template.data.close();
      template.data.callbacks.save(template.newValue.get());// TODO add, remove, update
    }
  },
  'click .event_toggleShowValues': function(event, template){
    stopEvent(event, template, this);
    template.showValues.toggle();
    template.numValuesToShow.set(10);
  },
  'click .event_showMore': function(event, template){
    stopEvent(event, template, this);
    template.numValuesToShow.inc(10);
  },
});
