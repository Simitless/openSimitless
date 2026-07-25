import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import './number.html';


Template.data_number.events({
  "focus/blur/change/input .event_dataValue": throttleInput(FieldEvents.updatdataFieldEventMap_fn, {focus: lockField, blur: unlockField})
});
Template.edit_number.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(FieldEvents.updateDefaultValueEventMap_fn, {focus: lockField, blur: unlockField})
});
Template.search_number.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});

Template.settings_number.events({
  'focus/blur/change/input .event_setStep': throttleInput(function setStep(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.step != event.target.value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.step", event.target.value, processErrorLoc(510));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_setValMax': throttleInput(function setValMax(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.valMax != event.target.value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.valMax", event.target.value, processErrorLoc(511));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_setValMin': throttleInput(function setValMin(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.valMin != event.target.value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.valMin", event.target.value, processErrorLoc(512));
    }
  }, {focus: lockField, blur: unlockField}),
});
