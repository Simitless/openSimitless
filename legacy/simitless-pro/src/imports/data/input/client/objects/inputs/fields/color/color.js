import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { getContrastYIQ, isDarkColor, isLightColor } from '/imports/tools/contrastColor.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/colorPicker/';
import './color.html';

// const colorValidRegex = /(^[a-zA-Z]+$)|(#(?:[0-9a-f]{2}){2,4}|#[0-9a-f]{3}|(?:rgba?|hsla?)\((?:\d+%?(?:deg|rad|grad|turn)?(?:,|\s)+){2,3}[\s\/]*[\d\.]+%?\))/i; // with names validated grossly
const colorValidRegex = /(#(?:[0-9a-f]{2}){2,4}|#[0-9a-f]{3}|(?:rgba?|hsla?)\((?:\d+%?(?:deg|rad|grad|turn)?(?:,|\s)+){2,3}[\s\/]*[\d\.]+%?\))/i; // only codes, not names
// validations from https://gist.github.com/olmokramer/82ccce673f86db7cda5e

function validateColorCSS(c) { // from https://stackoverflow.com/questions/6386090/validating-css-color-names
    const ele = document.createElement("div");
    ele.style.color = c;
    return ele.style.color.split(/\s+/).join('').toLowerCase();
}

function colorOnRendered(){
  this.$('.render_colorpicker').colorpicker({
    format: 'rgba',
    changeColor: ()=>{
      this.$('.render_colorpicker').change(); // trigger change to db using standard events
    },
  });
};

Template.data_color.onRendered(colorOnRendered);
Template.edit_color.onRendered(colorOnRendered);


Template.search_color.onRendered(function(){
  this.$('.render_colorpicker').colorpicker({
    format: 'rgba',
    changeColor: ()=>{
      this.$('.render_colorpicker').change(); // trigger change to db using standard events
    },
  });
});



Template.data_color.events({
  "focus/blur/change/input .event_dataValue": _.debounce(throttleInput(async function updatdataFieldEventMap(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update((!s.isBlank(event.target.value) && (colorValidRegex.test(event.target.value) || validateColorCSS(event.target.value)))? event.target.value : null);
  }, {focus: lockField, blur: unlockField, bufferTime: 2000}),500),
});

function updateDefaultValueEventMap(event, template) {
  stopEvent(event, template, this);
  console.log("updateDefaultValueEventMap_fn", event, template, this);
  const value = (!s.isBlank(event.target.value) && (colorValidRegex.test(event.target.value) || validateColorCSS(event.target.value)))? event.target.value : null;
  if (template.data.type.defVal != value) {
    console.log("update default Field Value", value);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
  }
}
Template.edit_color.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(updateDefaultValueEventMap, {focus: lockField, blur: unlockField}),
});

function updateSearchFieldEvents(event, template) {
  stopEvent(event, template, this);
  console.log("updateSearchFieldEvents_fn", event, template, this);
  const value = (!s.isBlank(event.target.value) && (colorValidRegex.test(event.target.value) || validateColorCSS(event.target.value)))? event.target.value : null;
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
}

Template.search_color.events({
  "focus/blur/change/input .event_searchValue": throttleInput(updateSearchFieldEvents),
});
