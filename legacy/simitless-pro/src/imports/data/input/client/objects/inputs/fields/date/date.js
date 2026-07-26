import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import moment from '/imports/tools/client/momentWithLocale.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/data/input/client/templates/warnNoInputCompatible.js';
import './date.html';

Template.data_date.events({
  "focus/blur/change/input .event_dataValue": throttleInput(async function updatdataFieldEvent(event, template) {
    stopEvent(event, template, this);
    const value = (!s.isBlank(event.target.value))? moment(new Date(event.target.value)).format('YYYY-MM-DD') : null; //ISO 8601
    await template.data.kickback.update((value == "Invalid date") ? null : value);
  }, {bufferTime: 2000, focus: lockField, blur: unlockField, processChangeAsInput: true}),
});

Template.edit_date.events({
  "focus/blur/change/input/click .event_typeDefaultValue": throttleInput(function updateDefaultValueEvent(event, template) {
    stopEvent(event, template, this);
    const value = (!s.isBlank(event.target.value))? moment(new Date(event.target.value)).format('YYYY-MM-DD') : null; //ISO 8601
    if (template.data.type.defVal != value) {

      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", (value == "Invalid date") ? null : value , processErrorLoc(171));
    }
  }, {bufferTime: 2000, focus: lockField, blur: unlockField, processChangeAsInput: true}),
  "click .event_typeDefaultValueDynamic": (event, template)=>{
    stopEvent(event, template, this);
    const value = (!!~["yesterday", "today", "tomorrow"].indexOf(event.target.value))? event.target.value : null; //ISO 8601
    if (template.data.type.defVal != value){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value , processErrorLoc(591));
    }
  },
});

Template.search_date.events({
  "focus/blur/change/input .event_searchValue": throttleInput(function updateSearchFieldEvents(event, template) {
    stopEvent(event, template, this);
    console.log("updateSearchFieldEvents_fn", event, template, this);
    const value = (!s.isBlank(event.target.value))? moment(new Date(event.target.value)).format('YYYY-MM-DD') : null; //ISO 8601
    const filters = template.data.search.filter;

    let changed = false;
    for(let i = 0; i < filters.length; i++){
      if(filters[i].id == template.data.filterStep && filters[i].val != value){
        filters[i].val = value;
        changed = true;
      }
    }
    if(changed){
      template.data.search.update("filter", filters);
    }
  }),
});

Template.settings_date.events({
  'change .event_setCountdown': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.countdown", !(template.data.type.opts && template.data.type.opts.countdown), processErrorLoc(610));
  },
});
