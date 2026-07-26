import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { FieldEvents } from '../fieldsEvents.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import moment from 'moment-timezone';
import delay from '/imports/tools/delay.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import 'bootstrap-select';
import 'bootstrap-select/dist/css/bootstrap-select.min.css';
import '/imports/style/selectPickerCorrections.css';

import './timezone.html';

const timezoneHelpers = {
  defaultLocaleZone: _.once(()=>{ return moment.tz.guess(); }),
  zoneNames: ()=>{ return moment.tz.names().map(z => moment.tz.zone(z));},
  displayZoneName: (name) => {return name && s.replaceAll(s.replaceAll(name,'/',' / '), '_', ' ');},
};

Template.data_timezone.helpers(timezoneHelpers);
Template.edit_timezone.helpers(timezoneHelpers);
Template.search_timezone.helpers(timezoneHelpers);

Template.data_timezone.events({
  "change .event_dataValue": FieldEvents.updatdataFieldEventMap_fn,
  'click .event_useLocalValue': async function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_useLocalValue");
    const prevButtonContent = deactivatebutton(button);

    await template.data.kickback.update(moment.tz.guess());
    await delay(500);
    reactivatebutton(button, prevButtonContent);
  }
});
Template.edit_timezone.events({
  "change .event_typeDefaultValue": FieldEvents.updateDefaultValueEventMap_fn,
  'click .event_useLocalValue': function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_useLocalValue");
    const prevButtonContent = deactivatebutton(button);
    const value = moment.tz.guess();
    if (template.data.type.defVal != value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, (error, result) => {
          processError(error, 171);
          reactivatebutton(button, prevButtonContent);
      });
    }else{
      reactivatebutton(button, prevButtonContent);
    }
  }
});
Template.search_timezone.events({
  "change .event_searchValue": FieldEvents.updateSearchFieldEvents_fn,
  'click .event_useLocalValue': function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_useLocalValue");
    const prevButtonContent = deactivatebutton(button);

    const value = moment.tz.guess();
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
    reactivatebutton(button, prevButtonContent);
  }
});


// https://silviomoreto.github.io/bootstrap-select/examples/
function renderSelectPicker(){
  // need to wait so that the "select" element on the page actually refreshes itself from the data.
  // Then, selectpicker takes the data from there
  this.autorun(()=>{
    const context = Template.currentData();
		// need to wait a second so that the "select" element on the page actually refreshes itself from the data.
		// Then, selectpicker takes the data from there
    Meteor.setTimeout(() => {
			const picker = this.$('.selectpicker');
			if(picker){
				if(Meteor.isMobile){
			    picker.selectpicker('mobile');
			  }
				picker.selectpicker('render');
				picker.selectpicker('refresh');
        Meteor.setTimeout(() => {
          this.$('.target_loadDatesSpinner').remove();
        }, 100);
			}
    }, 1000);
  });
}

Template.data_timezone.onRendered(renderSelectPicker);
Template.search_timezone.onRendered(renderSelectPicker);
Template.edit_timezone.onRendered(renderSelectPicker);
