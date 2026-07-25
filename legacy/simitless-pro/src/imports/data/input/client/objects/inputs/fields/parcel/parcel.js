import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import './parcel.html';


Template.data_parcel.events({
  "focus/blur/change/input .event_dataValue": throttleInput(FieldEvents.updatdataFieldEventMap_fn, {focus: lockField, blur: unlockField, processChangeAsInput: true})
});
Template.edit_parcel.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(FieldEvents.updateDefaultValueEventMap_fn, {focus: lockField, blur: unlockField, processChangeAsInput: true})
});
Template.search_parcel.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});
