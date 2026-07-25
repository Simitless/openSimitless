import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { Random } from 'meteor/random';
import './checkbox.html';
import '/imports/style/btn-not-decorated.css';

Template.edit_checkbox.helpers({
  stringifiedValue: function(val){
    if(val === true) return "true";
    else if(val === false) return "false";
    else if(val === null) return "";
    else if(val === undefined) return "";
    else return val;
  }
});


Template.edit_checkbox.events({
  "click .event_nullDefaultValue": function(event, template){
    stopEvent(event, template, this);
    if (template.data.type.defVal !== null) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(162));
    }
  }
});

Template.icon_checkbox.onCreated(function(){
  this.id = "checkbox_"+Random.id();
});

Template.icon_checkbox.events({
  "click .event_dataValue": async function(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update(!template.data.value);
  },
  "click .event_typeDefaultValue": function(event, template) {
    stopEvent(event, template, this);
    const value = !template.data.value;
    if (template.data.type.defVal !== value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(163));
    }
  },
  "click .event_searchValue": function(event, template) {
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

function setValTrue(event, template){
  stopEvent(event, template, this);
  if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.valTrue != event.target.value))){
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.valTrue", event.target.value, processErrorLoc(385));
  }
}
function setValFalse(event, template){
  stopEvent(event, template, this);
  if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.valFalse != event.target.value))){
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.valFalse", event.target.value, processErrorLoc(386));
  }
}

// context: type, app
Template.settings_checkbox.events({
  'change .event_setTheme': function(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.icon != event.target.value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.theme", event.target.value, processErrorLoc(384));
    }
  },
  'focus/blur/change/input .event_setValTrue': throttleInput(setValTrue),
  'focus/blur/change/input .event_setValFalse': throttleInput(setValFalse),
});
