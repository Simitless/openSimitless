import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Blaze } from 'meteor/blaze';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import sortable from 'jquery-ui-sortable';
import { FieldEvents } from '../fieldsEvents.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './valueselect.html';

Template.data_valueselect.events({"change .event_dataValue": FieldEvents.updatdataFieldEventMap_fn});
Template.edit_valueselect.events({"change .event_typeDefaultValue": FieldEvents.updateDefaultValueEventMap_fn});
Template.search_valueselect.events({"change .event_searchValue": FieldEvents.updateSearchFieldEvents_fn});


Template.settings_valueselect.events({
  "click .event_exportValues": async function(event, template){
    stopEvent(event, template, this);
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.alert({
      size: "medium",
      message: '<pre>'+ JSON.stringify(_.pick(template.data.type, 'values', 'labels', 'colors'), null, 2)+'</pre>',
      backdrop: undefined,
    });
  },
  "click .event_importValues": async function(event, template){
    stopEvent(event, template, this);
    const typeId = template.data.type._id;
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt(Locale.translate('data_fields_paste_list_values'), function(result) {
      if (result && result.length > 0) {
        const arrayvalues = result.split(";");
        for (let i = 0; i < arrayvalues.length; i++) {
          Meteor.setTimeout(()=>{
            const val = s.cleanDiacritics(arrayvalues[i]).replace(/[^a-zA-Z0-9]/,'');
            if(val.length > 0)
              Meteor.callWithLock("addSetting", "type", typeId, "values", val, processErrorLoc(166));
          },500*i); // respect rate limiting
        }
      }
    });
  },
  "click .event_deleteSelectedValue": function(event, template){
    stopEvent(event, template, this);
    const typeId = template.data.type._id;
    const value = this.toString();
    if(value || value == ''){
      new Confirmation({
  			message: Locale.translate('data_fields_delete_value_confirm', {value: value}),
  			title: Locale.translate('data_fields_delete_value_confirm_title'),
  			cancelText: Locale.translate('button_cancel'),
  			okText: Locale.translate('button_delete'),
  			success: false // whether the button should be green or red
  		}, (result) => {
  			if (result)
          Meteor.callWithLock("removeSetting", "type", typeId, "values", value, processErrorLoc(416));
  		});
  	}
  },
  "dblclick .event_clickDefaultValue": function(event, template){
    stopEvent(event, template, this);
    if (template.data.type.as != code) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", event.target.value, processErrorLoc(167));
    }
  },
  "submit .event_newValue": async function(event, template){
    stopEvent(event, template, this);
    const value = event.target.newValue.value;
    if(!s.isBlank(value)){
      try{
        await Meteor.callWithLockAsync("addSetting", "type", template.data.type._id, "values", value, true);
        template.find(event.target.newValue).value = "";
      }catch(error){
        processError(error, 168);
      }
    }
  },
  'change .event_setHideDefault': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.hideDefault", !(template.data.type.opts && template.data.type.opts.hideDefault), processErrorLoc(589));
  },
});

Template.settings_valueselect.onRendered(function() {
  const instance = this;
	instance.$('.sortableValues').sortable({
	  items: ".sortableValue",
	  handle: ".handle_moveValue",
	  stop: function (event, ui) {
	    let newPos = -1;
	    // get the dragged html element and the one before
	    const element = ui.item.get(0);
			const newParent = element.parentElement;
	    const before = ui.item.prev().get(0);
      const type = Blaze.getData(newParent).type;
      const values = type.values;
      if(before) newPos = values.indexOf(Blaze.getData(before));
			const oldPos = values.indexOf(Blaze.getData(element));
      if(newPos <= oldPos) newPos++;
      values.splice(newPos, 0, values.splice(oldPos, 1)[0]);
      Meteor.callWithLock("updateSetting", "type", type._id, "values", values, processErrorLoc(170));
	  }
	});
});
