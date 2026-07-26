import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import moment from 'moment-timezone';
import '/imports/data/input/client/templates/warnNoInputCompatible.js';
import '/imports/data/input/client/objects/inputs/fields/commons/timezoneFieldWrapper.js';
import './startend.html';
import './startend.css';
import '../tags.css';

//console.log("LOAD startend.js");

function initOnCreated(){
  this.showTimezonePicker = new ReactiveVar(false);
  this.displayTimeZone = new ReactiveVar(moment.tz.guess());
}

Template.data_startend.onCreated(initOnCreated);
Template.search_startend.onCreated(initOnCreated);
Template.edit_startend.onCreated(initOnCreated);

// TODO mutate from UTC to local time zone unless set in reactiveVar (TO BE ADDED)
function dateOnlyFromISO(value){
  if(value && _.isString(value)){
    return moment.tz(value, Template.instance().displayTimeZone.get()).format('YYYY-MM-DD');
  }
}

function timeOnlyFromISO(value, displayTimeZone){
  if(value && _.isString(value)){
    return moment.tz(value, (!_.isObject(displayTimeZone) && displayTimeZone) || Template.instance().displayTimeZone.get()).format('HH:mm');
  }
}

function timeZoneOnly(value){
  if(value && value.start){
    return moment.tz(value, Template.instance().displayTimeZone.get()).format('zz');
  }
}

function displayDateFromISO(value){
  if(value && value.start){
    return moment.tz(value.start, Template.instance().displayTimeZone.get()).format('lll') //YYYY-MM-DD HH:mm (Z)
        + ' ' + cleanDuration(value.duration); //YYYY-MM-DD HH:mm:ss (duration)
  }
}

function cleanDuration(durationISO = 'PT30M'){
  return durationISO.replace('P','').replace('T','').replace('M', 'm ').replace('H', 'h ').toLowerCase();
}

function duration(value){
  if(value && value.start){
    return cleanDuration(value.duration); // display ISO string in a better but still short format
  }
}

function eventSetTimeZone(instance){
  return {
    update(value){
      instance.displayTimeZone.set(value);
      instance.showTimezonePicker.set(false);
    },
    dismiss:()=>{
      instance.showTimezonePicker.set(false);
    }
  }
}

const defaultLocaleZone = _.once(()=>{ return moment.tz.guess(); })

function zoneNames(){ return moment.tz.names(); }

function sameZones(z1, z2){
  return z1 == z2;// TODO check for equivalent zones
}

Template.data_startend.helpers({
  dateOnlyFromISO, timeOnlyFromISO, timeZoneOnly, displayDateFromISO, duration,
  eventSetTimeZone, defaultLocaleZone, zoneNames, sameZones
});

Template.data_startend.events({
  "focus/blur/change/input .event_dataValueStartTime, focus/blur/change/input .event_dataValueStartDate": throttleInput(async function(event, template) {
    stopEvent(event, template, this);
    const inputValue = template.$('.event_dataValueStartDate').val() + 'T' + (template.$('.event_dataValueStartTime').val() || timeOnlyFromISO(moment().minute(Math.round(moment().minute()/15)*15).startOf('minute').toISOString(), template.displayTimeZone.get()));
    if(inputValue.startsWith('T')){ // null date time
      await template.data.kickback.update(null);
      template.$('.event_dataValueStartDate, .event_dataValueStartTime').removeClass('validation_warn');
    }else{
      try{
        const duration = moment.duration(template.data.value && template.data.value.duration || 'PT30M');
        const setVal = moment.tz(inputValue, template.displayTimeZone.get()).toISOString();
        await template.data.kickback.update((s.isBlank(setVal))? null : {
          start: setVal,
          duration: duration.toISOString(),
          end: moment.tz(setVal, template.displayTimeZone.get()).add(moment.duration(duration || 'PT30M')).toISOString(),
        });
        template.$('.event_dataValueStartDate, .event_dataValueStartTime').removeClass('validation_warn');
      }catch(e){
        console.log("Invalid date for now, not saving yet", e, inputValue);
        template.$('.event_dataValueStartDate, .event_dataValueStartTime').addClass('validation_warn');
      }
    }
  }, {focus: lockField, blur: unlockField, processChangeAsInput: true, jqueryvalueField: '.event_dataValueStartDate, .event_dataValueStartTime'}),
  "focus/blur/change/input .event_dataValueEndTime, focus/blur/change/input .event_dataValueEndDate": throttleInput(async function(event, template) {
    stopEvent(event, template, this);
    const inputValue = template.$('.event_dataValueEndDate').val() + 'T' + (template.$('.event_dataValueEndTime').val() || template.$('.event_dataValueStartTime').val() || timeOnlyFromISO(moment().minute(Math.round(moment().minute()/15)*15).startOf('minute').toISOString(), template.displayTimeZone.get()));
    if(inputValue.startsWith('T')){ // null date time  == 'T'
      if(template.data.value){
        const duration = moment.duration((template.data.value && template.data.value.duration) || 'PT30M');
        await template.data.kickback.update({
          start: moment(template.data.value && template.data.value.start).toISOString(),
          duration: duration.toISOString(),
          end: moment.tz(template.data.value && template.data.value.start, template.displayTimeZone.get()).add(moment.duration(duration || 'PT30M')).toISOString(),
        });
        template.$('.event_dataValueStartDate, .event_dataValueStartTime').removeClass('validation_warn');
      }else{
        await template.data.kickback.update(null);
        template.$('.event_dataValueStartDate, .event_dataValueStartTime').removeClass('validation_warn');
      }
    }else{
      try{
        if(s.isBlank(inputValue)){
          await template.data.kickback.update(null);
        }else{
          const endDate = moment.tz(inputValue, template.displayTimeZone.get());
          let startDate = (template.data.value && template.data.value.start && moment(template.data.value.start) || endDate.clone().subtract(30, 'm'));
          if(endDate.isBefore(startDate)){
            startDate = endDate.clone().subtract(moment.duration(template.data.value && template.data.value.duration || 'PT30M'));
          }
          await template.data.kickback.update({
            start: startDate.toISOString(),
            duration: moment.duration(endDate.diff(startDate)).toISOString(),
            end: endDate.toISOString(),
          });
        }

        template.$('.event_dataValueEndDate, .event_dataValueEndTime').removeClass('validation_warn');
      }catch(e){
        console.log("Invalid date for now, not saving yet", inputValue);
        template.$('.event_dataValueEndDate, .event_dataValueEndTime').addClass('validation_warn');
      }
    }
  }, {focus: lockField, blur: unlockField, processChangeAsInput: true, jqueryvalueField: '.event_dataValueEndDate, .event_dataValueEndTime'}),
  'click .event_valueNow': async function(event, template){
    stopEvent(event, template, this);
    try{
      const endDate = moment();
      endDate.minute(Math.round(endDate.minute()/15)*15).startOf('minute').toISOString(); // round to the nearest quater hour
      const startDate = endDate.clone().subtract(moment.duration(template.data.value && template.data.value.duration || 'PT30M'));

      await template.data.kickback.update({
        start: startDate.toISOString(),
        duration: moment.duration(endDate.diff(startDate)).toISOString(),
        end: endDate.toISOString(),
      });
      template.$('.event_dataValueEndDate, .event_dataValueEndTime').removeClass('validation_warn');
    }catch(e){
      console.log("Invalid date for now, not saving yet", inputValue);
      template.$('.event_dataValueEndDate, .event_dataValueEndTime').addClass('validation_warn');
    }
  },
  'click .event_changeTimeZone': function(event, template){
    stopEvent(event, template, this);
    template.showTimezonePicker.set(true);
  }
});

Template.edit_startend.helpers({
  dateOnlyFromISO, timeOnlyFromISO, timeZoneOnly, displayDateFromISO, duration,
  eventSetTimeZone, defaultLocaleZone, zoneNames, sameZones
});

Template.edit_startend.events({
  "focus/blur/change/input .event_typeDefaultValueStartTime, focus/blur/change/input .event_typeDefaultValueStartDate": throttleInput(function(event, template) {
    stopEvent(event, template, this);
    const inputValue = template.$('.event_typeDefaultValueStartDate').val() + 'T' + (template.$('.event_typeDefaultValueStartTime').val() || timeOnlyFromISO(moment().minute(Math.round(moment().minute()/15)*15).startOf('minute').toISOString(), template.displayTimeZone.get()));
    if(inputValue.startsWith('T')){ // null date time
      if (template.data.type.defVal != null) {
        Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(171));
      }
      template.$('.event_typeDefaultValueStartDate, .event_typeDefaultValueStartTime').removeClass('validation_warn');
    }else{
      try{
        const duration = moment.duration(template.data.type.defVal && template.data.type.defVal.duration || 'PT30M');
        const setVal = moment.tz(inputValue, template.displayTimeZone.get()).toISOString();
        const value = (s.isBlank(setVal))? null: {
          start: setVal,
          duration: duration.toISOString(),
          end: moment.tz(setVal, template.displayTimeZone.get()).add(moment.duration(duration || 'PT30M')).toISOString(),
        };
        if (
          ( value == null && template.data.type.defVal!= null)
            || (value != null && template.data.type.defVal == null)
            || template.data.type.defVal.start != value.start
            || template.data.type.defVal.duration != value.duration) {
          Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
        }
        template.$('.event_typeDefaultValueStartDate, .event_typeDefaultValueStartTime').removeClass('validation_warn');
      }catch(e){
        console.log("Invalid date for now, not saving yet", e, inputValue);
        template.$('.event_typeDefaultValueStartDate, .event_typeDefaultValueStartTime').addClass('validation_warn');
      }
    }
  }, {focus: lockField, blur: unlockField, processChangeAsInput: true, jqueryvalueField: '.event_typeDefaultValueStartDate, .event_typeDefaultValueStartTime'}),
  "focus/blur/change/input .event_typeDefaultValueEndTime, focus/blur/change/input .event_typeDefaultValueEndDate": throttleInput(function(event, template) {
    stopEvent(event, template, this);
    const inputValue = template.$('.event_typeDefaultValueEndDate').val() + 'T' + (template.$('.event_typeDefaultValueEndTime').val() || template.$('.event_typeDefaultValueStartTime').val() || timeOnlyFromISO(moment().minute(Math.round(moment().minute()/15)*15).startOf('minute').toISOString(), template.displayTimeZone.get()));
    if(inputValue.startsWith('T')){ // null date time
      if(template.data.type.defVal){
        const duration = moment.duration((template.data.type.defVal && template.data.type.defVal.duratio) || 'PT30M');
        const value = (s.isBlank(setVal))? null: {
          start: moment(template.data.type.defVal && template.data.type.defVal.start).toISOString(),
          duration: duration.toISOString(),
          end: moment.tz(setVal, template.displayTimeZone.get()).add(moment.duration(duration || 'PT30M')).toISOString(),
        };
        if (
          ( value == null && template.data.type.defVal!= null)
            || (value != null && template.data.type.defVal == null)
            || template.data.type.defVal.start != value.start
            || template.data.type.defVal.duration != value.duration) {
          Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(566));
        }
        template.$('.event_typeDefaultValueStartDate, .event_typeDefaultValueStartTime').removeClass('validation_warn');
      }else{
        if (template.data.type.defVal != null) {
          Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(567));
        }
        template.$('.event_typeDefaultValueStartDate, .event_typeDefaultValueStartTime').removeClass('validation_warn');
      }
    }else{
      try{
        if(s.isBlank(inputValue)){
          if(template.data.type.defVal != null) {
            Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(568));
          }
        }else{
          const endDate = moment.tz(inputValue, template.displayTimeZone.get());
          let startDate = (template.data.type.defVal && template.data.type.defVal.start && moment(template.data.type.defVal.start) || endDate.clone().subtract(30, 'm'));
          if(endDate.isBefore(startDate)){
            startDate = endDate.clone().subtract(moment.duration(template.data.type.defVal && template.data.type.defVal.duration || 'PT30M'));
          }

          const value = {
            start: startDate.toISOString(),
            duration: moment.duration(endDate.diff(startDate)).toISOString(),
            end: endDate.toISOString(),
          };
          if (
            ( value == null && template.data.type.defVal!= null)
              || (value != null && template.data.type.defVal == null)
              || template.data.type.defVal.start != value.start
              || template.data.type.defVal.duration != value.duration) {
            Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(569));
          }
        }
        template.$('.event_typeDefaultValueEndDate, .event_typeDefaultValueEndTime').removeClass('validation_warn');
      }catch(e){
        console.log("Invalid date for now, not saving yet", inputValue);
        template.$('.event_typeDefaultValueEndDate, .event_typeDefaultValueEndTime').addClass('validation_warn');
      }
    }
  }, {focus: lockField, blur: unlockField, processChangeAsInput: true, jqueryvalueField: '.event_typeDefaultValueEndDate, .event_typeDefaultValueEndTime'}),


  "focus/blur/change/input .event_typeDefaultValue": function(event, template) {
    stopEvent(event, template, this);
    const value = (!s.isBlank(event.target.value))? event.target.value : null;
    if (template.data.type.defVal != value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
    }
  },
  'click .event_valueNow': function(event, template){
    stopEvent(event, template, this);
    try{
      const endDate = moment();
      endDate.minute(Math.round(endDate.minute()/15)*15).startOf('minute').toISOString(); // round to the nearest quater hour
      const startDate = endDate.clone().subtract(moment.duration(template.data.value && template.data.value.duration || 'PT30M'));

      const value = {
        start: startDate.toISOString(),
        duration: moment.duration(endDate.diff(startDate)).toISOString(),
        end: endDate.toISOString(),
      };

      if (
        ( value == null && template.data.type.defVal!= null)
          || (value != null && template.data.type.defVal == null)
          || template.data.type.defVal.start != value.start
          || template.data.type.defVal.duration != value.duration) {
        Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
      }

      template.$('.event_dataValueEndDate, .event_dataValueEndTime').removeClass('validation_warn');
    }catch(e){
      console.log("Invalid date for now, not saving yet", inputValue);
      template.$('.event_dataValueEndDate, .event_dataValueEndTime').addClass('validation_warn');
    }
  },
  'click .event_changeTimeZone': function(event, template){
    stopEvent(event, template, this);
    template.showTimezonePicker.set(true);
  }
});

Template.search_startend.helpers({
  dateOnlyFromISO, timeOnlyFromISO, timeZoneOnly, displayDateFromISO, duration,
  eventSetTimeZone, defaultLocaleZone, zoneNames, sameZones
});

Template.search_startend.events({
  "focus/blur/change/input .event_searchValueDate, focus/blur/input .event_searchValueTime": throttleInput(function(event, template) {
    stopEvent(event, template, this);
    const inputValue = template.$('.event_searchValueDate').val() + 'T'
          + (template.$('.event_searchValueTime').val() || timeOnlyFromISO(moment().minute(Math.round(moment().minute()/5)*5).startOf('minute').toISOString()));
    try{
      const value =  moment.tz(inputValue, template.displayTimeZone.get()).toISOString();
      const filters = template.data.search.filter;

      for(let i = 0; i < filters.length; i++){
        if(filters[i].id == template.data.filterStep && filters[i].val != value){
          filters[i].val = value;
          console.log("search value filter", filters);
          template.data.search.update("filter", filters);

          template.$('.event_searchValueDate, .event_searchValueTime').removeClass('validation_warn');
          break;
        }
      }
    }catch(e){
      console.log("Invalid date for now, not saving yet", inputValue);
      template.$('.event_searchValueDate, .event_searchValueTime').addClass('validation_warn');
    }
  }, {processChangeAsInput: true}),
  "click .event_searchValueToday": function(event, template) {
    stopEvent(event, template, this);
    const value = (new Date()).toISOString();
    const filters = template.data.search.filter;

    for(let i = 0; i < filters.length; i++){
      if(filters[i].id == template.data.filterStep && filters[i].val != value){
        filters[i].val = value;
        console.log("search value today filter", filters);
        template.data.search.update("filter", filters);
        break;
      }
    }
  },
  'click .event_changeTimeZone': function(event, template){
    stopEvent(event, template, this);
    template.showTimezonePicker.set(true);
  }
});


Template.settings_startend.events({
  'change .event_setHideTZ': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.hideTZ", !(template.data.type.opts && template.data.type.opts.hideTZ), processErrorLoc(495));
  },
});
