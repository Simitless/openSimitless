import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import './toggle.html';
import '/imports/style/btn-not-decorated.css';

Template.edit_toggle.helpers({
  stringifiedValue: function(val){
    if(val === true) return "true";
    else if(val === false) return "false";
    else if(val === null) return "";
    else if(val === undefined) return "";
    else return val;
  }
});


Template.edit_toggle.events({
  "click .event_nullDefaultValue": function(event, template){
    stopEvent(event, template, this);
    if (template.data.type.defVal !== null) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(164));
    }
  }
});

Template.icon_toggle.events({
  "change .event_dataValue": async function(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update(!template.data.value);
  },
  "change .event_typeDefaultValue": function(event, template) {
    stopEvent(event, template, this);
    const value = !template.data.value;
    if (template.data.type.defVal !== value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(165));
    }
  },
  "change .event_searchValue": function(event, template) {
    stopEvent(event, template, this);
    const value = !template.data.value;
    const filters = template.data.search.filter;

    for(let i = 0; i < filters.length; i++){
      if(filters[i].id == template.data.filterStep){
        filters[i].val = value;
      }
    }
    template.data.search.update("filter", filters);
  }
});

Template.settings_toggle.events({
  'change .event_setVisual': function(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.icon != event.target.value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.visual", event.target.value, processErrorLoc(387));
    }
  },
  'focus/blur/change/input .event_setValTrue': throttleInput(function setValTrue(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.valTrue != event.target.value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.valTrue", event.target.value, processErrorLoc(385));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_setValFalse': throttleInput(function setValFalse(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.valFalse != event.target.value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.valFalse", event.target.value, processErrorLoc(386));
    }
  }, {focus: lockField, blur: unlockField}),
});
