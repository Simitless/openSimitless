import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { Random } from 'meteor/random';
import './identitext.html';
import './identitext.css';

// this could conflict with other react-aware libraries but is the best way to delegate assets to external server
Template.data_identitext.onCreated(function(){
  this.canvasId = `identitext_${Random.id()}`; //_identitext_${this.data.parent._id}_${this.data.type._id} // same code is sometimes rendered twice

  this.value = new ReactiveVar();
  this.autorun(()=>{ // avoid too many redrawing when other values of context than "value" changes
    this.value.set(Template.currentData().value);
  });
});

Template.data_identitext.onRendered(async function(){
  Meteor.defer(()=>{
    this.autorun(async ()=>{
      const context = Template.currentData();
      if(!(context.type && context.type.opts && context.type.opts.nobar) && !s.isBlank(context.value)){
        const {default: JsBarcode} = await import('jsbarcode');
        const canvas = this.$('#'+this.canvasId);
        canvas && canvas.JsBarcode(
          ""+this.value.get(),
          {
            format: 'CODE128',
            width: (this.data.inline)?1.5:2,
            height: (this.data.inline)?13:25,
            background: 'transparent',
            margin: 1,
            textMargin: 1,
            fontSize: 12,
          }
        );
      }
    });
  });
});

// Template.data_identitext.helpers({ });

function filterNumber(event, template) {
  event.target.value = event.target.value.replace(/[^0-9]/g,'');
}

Template.data_identitext.events({
  "input input[type='number']": filterNumber,
  "focus/blur/change/input .event_dataValue": throttleInput(async function updatdataFieldEventMap(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update(event.target.value);
  }, {focus: lockField, blur: unlockField}),
});

Template.edit_identitext.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(FieldEvents.updateDefaultValueEventMap_fn, {focus: lockField, blur: unlockField})
});

Template.search_identitext.events({
  "input input[type='number']": filterNumber,
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn),
});

Template.settings_identitext.events({
  'change .event_setGlobalIncr': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.globalIncr", !(template.data.type.opts && template.data.type.opts.globalIncr), processErrorLoc(618));
  },
  'change .event_setNumIncr': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.numIncr", !(template.data.type.opts && template.data.type.opts.numIncr), processErrorLoc(619));
  },
  'change .event_setUpIncr': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.upIncr", !(template.data.type.opts && template.data.type.opts.upIncr), processErrorLoc(620));
  },
  'change .event_setNobar': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.nobar", !(template.data.type.opts && template.data.type.opts.nobar), processErrorLoc(622));
  },
});
