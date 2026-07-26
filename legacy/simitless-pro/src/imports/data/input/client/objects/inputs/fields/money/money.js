import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import './money.html';


Template.data_money.events({
  "input .event_dataValue": function(event, template) {
    stopEvent(event, template, this);
    if(parseInt(event.target.value*100) != event.target.value*100)
    event.target.value = Math.round(event.target.value*100)/100;
  },
  "focus/blur/change/input .event_dataValue": throttleInput(FieldEvents.updatdataFieldEventMap_fn, {focus: lockField, blur: unlockField}),
});
Template.edit_money.events({
  'input .event_typeDefaultValue': function(event, template) {
    stopEvent(event, template, this);
    if(parseInt(event.target.value*100) != event.target.value*100)
    event.target.value = Math.round(event.target.value*100)/100;
  },
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(FieldEvents.updateDefaultValueEventMap_fn, {focus: lockField, blur: unlockField}),
});
Template.search_money.events({
  'input .event_searchValue': function(event, template) {
    stopEvent(event, template, this);
    if(parseInt(event.target.value*100) != event.target.value*100)
    event.target.value = Math.round(event.target.value*100)/100;
  },
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn),
});
