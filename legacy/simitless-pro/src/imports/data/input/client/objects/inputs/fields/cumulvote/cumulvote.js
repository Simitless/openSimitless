import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import './cumulvote.html';
import '/imports/style/btn-not-decorated.css';


Template.data_cumulvote.onCreated(function(){
  this.voted = new ReactiveVar(0);
});

Template.data_cumulvote.events({
  "click .event_dataValueUp": async function(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update((template.data.value || 0)+1);
    template.voted.set(1);
  },
  "click .event_dataValueDown": async function(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update((template.data.value || 0)-1);
    template.voted.set(-1);
  },
});


Template.edit_cumulvote.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(FieldEvents.updateDefaultValueEventMap_fn, {focus: lockField, blur: unlockField})
});
Template.search_cumulvote.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});
