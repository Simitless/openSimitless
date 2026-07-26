import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js'
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './url.html';


Template.data_url.events({
  "focus/blur/change/input .event_dataValue": throttleInput(async function(event, template) {
    stopEvent(event, template, this);
    const value = event.target.value;
    await template.data.kickback.update((value && typeof value == 'string' && value.length > 0)? value.replace(/^(?!(?:\w+:)?\/\/)/, 'https://') : value);
  }, {focus: lockField, blur: unlockField, bufferTime: 2000, processChangeAsInput: true})
});
Template.edit_url.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(function(event, template) {
    stopEvent(event, template, this);
    const value = event.target.value;

    if (template.data.type.defVal != value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal",
        (value && typeof value == 'string' && value.length > 0)? value.replace(/^(?!(?:\w+:)?\/\/)/, 'https://') : value,
        processErrorLoc(586));
    }
  }, {focus: lockField, blur: unlockField, bufferTime: 2000, processChangeAsInput: true})
});
Template.search_url.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});
