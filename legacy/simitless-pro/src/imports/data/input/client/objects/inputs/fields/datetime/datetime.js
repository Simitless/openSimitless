import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import moment from 'moment-timezone';
import '/imports/data/input/client/objects/inputs/fields/timezone/timezone.js';
import '/imports/data/input/client/templates/warnNoInputCompatible.js';
import '/imports/data/input/client/objects/inputs/fields/commons/timezoneFieldWrapper.js'
import './datetime.html';
import './datetime.css';

function initOnCreated(){
  this.showTimezonePicker = new ReactiveVar(false);
  this.displayTimeZone = new ReactiveVar(moment.tz.guess());
}

Template.data_datetime.onCreated(initOnCreated);
Template.search_datetime.onCreated(initOnCreated);
Template.edit_datetime.onCreated(initOnCreated);

// TODO mutate from UTC to local time zone unless set in reactiveVar (TO BE ADDED)
function dateOnlyFromISO(value){
  if(value && _.isString(value)){
    return moment.tz(value, Template.instance().displayTimeZone.get()).format('YYYY-MM-DD');
  }
}

function timeOnlyFromISO(value){
  if(value && _.isString(value)){
    return moment.tz(value, Template.instance().displayTimeZone.get()).format('HH:mm');
  }
}

function timeZoneOnly(value){
  if(value && _.isString(value)){
    return moment.tz(value, Template.instance().displayTimeZone.get()).format('zz');
  }
}

function displayDateFromISO(value){
  if(value && _.isString(value)){
    return moment.tz(value, Template.instance().displayTimeZone.get()).format('lll'); //YYYY-MM-DD HH:mm (Z)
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

Template.data_datetime.helpers({
  dateOnlyFromISO, timeOnlyFromISO, timeZoneOnly, displayDateFromISO, eventSetTimeZone, defaultLocaleZone, zoneNames, sameZones
});

Template.data_datetime.events({
  "focus/blur/change/input .event_dataValueTime, focus/blur/change/input .event_dataValueDate": throttleInput(async function updatdataFieldEvent(event, template) {
    stopEvent(event, template, this);
    const inputTime = template.$('.event_dataValueTime').val();
    const inputValue = template.$('.event_dataValueDate').val()+'T'+inputTime;
    if(inputValue == 'T'){ // null date time
      await template.data.kickback.update(null);
    }else{
      try{
        await template.data.kickback.update((!s.isBlank(inputValue))? moment.tz(inputValue, template.displayTimeZone.get()).toISOString() : null);
        if(!s.isBlank(inputTime)) template.$('.event_dataValueDate, .event_dataValueTime').removeClass('validation_warn');
        else template.$('.event_dataValueTime').addClass('validation_warn');
      }catch(e){
        console.log("Invalid date for now, not saving yet", inputValue);
        template.$('.event_dataValueDate, .event_dataValueTime').addClass('validation_warn');
      }
    }
  }, {bufferTime: 2000, focus: lockField, blur: unlockField, processChangeAsInput: true, jqueryvalueField: '.event_dataValueDate, .event_dataValueTime'}),
  'click .event_valueNow': async function(event, template){
    stopEvent(event, template, this);
    try{
      await template.data.kickback.update(moment().toISOString());
      template.$('.event_dataValueDate, .event_dataValueTime').removeClass('validation_warn');
    }catch(e){
      template.$('.event_dataValueDate, .event_dataValueTime').addClass('validation_warn');
    }
  },
  'click .event_changeTimeZone': function(event, template){
    stopEvent(event, template, this);
    template.showTimezonePicker.set(true);
  }
});

Template.edit_datetime.helpers({
  dateOnlyFromISO, timeOnlyFromISO, timeZoneOnly, displayDateFromISO, eventSetTimeZone, defaultLocaleZone, zoneNames, sameZones
});

Template.edit_datetime.events({
  "focus/blur/change/input .event_typeDefaultValueTime, focus/blur/change/input .event_typeDefaultValueDate": throttleInput(function(event, template) {
    stopEvent(event, template, this);
    const inputTime = template.$('.event_typeDefaultValueTime').val();
    const inputValue = template.$('.event_typeDefaultValueDate').val()+'T'+inputTime;
    try{
      const value = (!s.isBlank(inputValue))? moment.tz(inputValue, template.displayTimeZone.get()).toISOString() : null;
      if (template.data.type.defVal != value) {
        Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
      }
      if(!s.isBlank(inputTime)) template.$('.event_typeDefaultValueDate, .event_typeDefaultValueTime').removeClass('validation_warn');
      else template.$('.event_typeDefaultValueTime').addClass('validation_warn');
    }catch(e){
      console.log("Invalid date for now, not saving yet", inputValue);
      template.$('.event_typeDefaultValueDate, .event_typeDefaultValueTime').addClass('validation_warn');
    }
  }, {bufferTime: 2000, focus: lockField, blur: unlockField, processChangeAsInput: true, jqueryvalueField: '.event_typeDefaultValueDate, .event_typeDefaultValueTime'}),
  "focus/blur/change/input .event_typeDefaultValue": function(event, template) {
    stopEvent(event, template, this);

    const value = (!s.isBlank(event.target.value))? event.target.value : null;
    if (template.data.type.defVal != value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
    }
  },
  'click .event_valueNow': function(event, template){
    stopEvent(event, template, this);
    const value = moment().toISOString();
    if (template.data.type.defVal != value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
    }
  },
  'click .event_changeTimeZone': function(event, template){
    stopEvent(event, template, this);
    template.showTimezonePicker.set(true);
  }
});

Template.search_datetime.helpers({
  dateOnlyFromISO, timeOnlyFromISO, timeZoneOnly, displayDateFromISO, eventSetTimeZone, defaultLocaleZone, zoneNames, sameZones
});

Template.search_datetime.events({
  "focus/blur/change/input .event_searchValueDate, focus/blur/change/input .event_searchValueTime": function updateSearchFieldEvents(event, template) {
    stopEvent(event, template, this);
    const inputValue = template.$('.event_searchValueDate').val() + 'T'
          + (template.$('.event_searchValueTime').val() || timeOnlyFromISO(moment().minute(Math.round(moment().minute()/5)*5).startOf('minute').toISOString()));
    try{
      const value =  moment.tz(inputValue, template.displayTimeZone.get()).toISOString();
      const filters = template.data.search.filter;

      for(let i = 0; i < filters.length; i++){
        if(filters[i].id == template.data.filterStep && filters[i].val != value){
          filters[i].val = value;
          template.data.search.update("filter", filters);
          template.$('.event_searchValueDate, .event_searchValueTime').removeClass('validation_warn');
          break;
        }
      }
    }catch(e){
      console.log("Invalid date for now, not saving yet", inputValue);
      template.$('.event_searchValueDate, .event_searchValueTime').addClass('validation_warn');
    }
  },
  "click .event_searchValueToday": function updateSearchFieldEvents(event, template) {
    stopEvent(event, template, this);
    const value = (new Date()).toISOString();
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
  },
  'click .event_changeTimeZone': function(event, template){
    stopEvent(event, template, this);
    template.showTimezonePicker.set(true);
  }
});


Template.settings_datetime.events({
  'change .event_setHideTZ': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.hideTZ", !(template.data.type.opts && template.data.type.opts.hideTZ), processErrorLoc(611));
  },
  'change .event_setHideNow': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.hideNow", !(template.data.type.opts && template.data.type.opts.hideNow), processErrorLoc(612));
  },
  'change .event_setCountdown': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.countdown", !(template.data.type.opts && template.data.type.opts.countdown), processErrorLoc(610));
  },
});
