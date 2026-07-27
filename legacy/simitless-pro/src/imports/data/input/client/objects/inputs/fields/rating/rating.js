import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import './rating.html';
import '/imports/style/btn-not-decorated.css';

const ratingHelpers = {
  rateStep: function(value, min, max){
    if(_.isNumber(min) && _.isNumber(max)){
      min = Math.max(min, 1);
      let result = new Array(max+1-min);
      for(let i = 0; i< result.length; i++){
        result[i] = {
          active: (value && value >= min+i)? true: false,
          val: min+i
        };
      }
      return  result;
    }
  }
};

Template.data_rating.helpers(ratingHelpers);
Template.search_rating.helpers(ratingHelpers);
Template.edit_rating.helpers(ratingHelpers);

Template.edit_rating.events({
  "click .event_nullDefaultValue": function(event, template){
    stopEvent(event, template, this);
    if (template.data.type.defVal !== null) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(184));
    }
  }
});

Template.icon_rating.events({
  "click .event_dataValue": async function(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update(template.data.val);
  },
  "click .event_typeDefaultValue": function(event, template) {
    stopEvent(event, template, this);
    const value = template.data.val;
    if (template.data.type.defVal !== value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(185));
    }
  },
  "click .event_searchValue": function(event, template) {
    stopEvent(event, template, this);
    const value = template.data.val;
    const filters = template.data.search.filter;

    for(let i = 0; i < filters.length; i++){
      if(filters[i].id == template.data.filterStep){
        filters[i].val = value;
      }
    }
    template.data.search.update("filter", filters);
  }
});

Template.settings_rating.events({
  'change .event_setIcon': function(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && template.data.type.opts.icon != event.target.value)){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.icon", event.target.value, processErrorLoc(390));
    }
  },
  'focus/blur/change/input .event_setMin': throttleInput(function setMin(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && template.data.type.opts.min != event.target.value)){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.min", Math.max(event.target.value, 0), processErrorLoc(391));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_setMax': throttleInput(function setMax(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && template.data.type.opts.max != event.target.value)){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.max", Math.min(event.target.value, 100), processErrorLoc(392));
    }
  }, {focus: lockField, blur: unlockField}),
});
