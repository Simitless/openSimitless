import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import './slider.html';
import './slider.css';

Template.settings_slider.events({
  'focus/blur/change/input .event_setMin': throttleInput(function setMin(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && template.data.type.opts.min != event.target.value)){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.min", event.target.value, processErrorLoc(393));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_setMax': throttleInput(function setMax(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && template.data.type.opts.max != event.target.value)){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.max", event.target.value, processErrorLoc(394));
    }
  }, {focus: lockField, blur: unlockField}),
});


Template.data_slider.events({"change .event_dataValue": FieldEvents.updatdataFieldEventMap_fn});
Template.edit_slider.events({"click/change .event_typeDefaultValue": FieldEvents.updateDefaultValueEventMap_fn});
Template.search_slider.events({"change .event_searchValue": FieldEvents.updateSearchFieldEvents_fn});
