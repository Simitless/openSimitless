import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import moment from '/imports/tools/client/momentWithLocale.js';
import '/node_modules/bootstrap-duration-picker/dist/bootstrap-duration-picker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './duration.html';
import './duration.css';


Template.data_duration.onRendered(function(){
  if(this.data.editable){
    const template = this;
    Meteor.defer(()=>{
      template.pickerElement = $('#'+template.data.fieldId).durationPicker({
        // translations: {
        //   day: 'dia',
        //   hour: 'hora',
        //   minute: 'minuto',
        //   second: 'segundo',
        //   days: 'dias',
        //   hours: 'horas',
        //   minutes: 'minutos',
        //   seconds: 'segundos',
        // },
        // showSeconds: true,
        // showDays: true,
        onChanged: _.debounce(async function(value, isInitializing){
          if(!isInitializing){
            await template.data.kickback.update(moment.duration(`PT${value}S`).toISOString());
          }
        },1500)
      });
      template.picker = template.pickerElement.data('durationPicker');

      template.autorun(()=>{
        const context = Template.currentData();
        if(context.value){
          const duration = moment.duration(context.value);
          if(duration && duration.isValid()){
            template.picker.setValue(duration.asSeconds());
          }
        }
      });
    });
  }
});

Template.data_duration.onDestroyed(function () {
  this.picker && this.picker.destroy();
});

Template.edit_duration.onRendered(function(){
  const template = this;
  Meteor.defer(()=>{
    template.pickerElement = $(`#${this.data.type._id}_default`).durationPicker({
      // translations: {
      //   day: 'dia',
      //   hour: 'hora',
      //   minute: 'minuto',
      //   second: 'segundo',
      //   days: 'dias',
      //   hours: 'horas',
      //   minutes: 'minutos',
      //   seconds: 'segundos',
      // },
      // showSeconds: true,
      // showDays: true,
      onChanged: _.debounce(async function(value, isInitializing){
        console.log("onChanged", value, isInitializing);
        if(!isInitializing){
          const newVal = moment.duration(`PT${value}S`).toISOString(); //ISO 8601
          if (template.data.type.defVal != newVal) {
            Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", newVal, processErrorLoc(171));
          }
        }
      },1500)
    });
    template.picker = template.pickerElement.data('durationPicker');

    template.autorun(()=>{
      const context = Template.currentData();
      if(context.type.defVal){
        const duration = moment.duration(context.type.defVal);
        if(duration && duration.isValid()){
          template.picker.setValue(duration.asSeconds());
        }
      }
    });
  });
});

Template.edit_duration.onDestroyed(function () {
  this.picker && this.picker.destroy();
});


Template.data_duration.helpers({
  cleanDuration: function(durationISO){
    if(!_.isEmpty(durationISO)){
      return durationISO.replace('P','').replace('T','').replace('M', 'm ').replace('H', 'h ').toLowerCase();
    }
  }
});

// Template.edit_duration.helpers({});

Template.search_duration.events({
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
