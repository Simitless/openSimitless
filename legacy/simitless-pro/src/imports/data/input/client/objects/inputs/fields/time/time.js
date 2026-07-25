import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/data/input/client/templates/warnNoInputCompatible.js';
import './time.html';

Template.data_time.events({
  "focus/blur/change/input .event_dataValue": throttleInput(async function updatdataFieldEventMap(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update(event.target.value); //ISO 8601
  }, {focus: lockField, blur: unlockField, processChangeAsInput: true}),
});

Template.edit_time.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(function updateDefaultValueEventMap(event, template) {
    stopEvent(event, template, this);
    const value = event.target.value; //ISO 8601
    if (template.data.type.defVal != value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
    }
  }, {focus: lockField, blur: unlockField, processChangeAsInput: true}),
});

Template.search_time.events({
  "focus/blur/change/input .event_searchValue": throttleInput(function updateSearchFieldEvents(event, template) {
    stopEvent(event, template, this);
    console.log("updateSearchFieldEvents_fn", event, template, this);
    const value = event.target.value; //ISO 8601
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
