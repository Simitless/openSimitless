import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Blaze } from 'meteor/blaze';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import sortable from 'jquery-ui-sortable';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
// import 'bootstrap-select';
// import 'bootstrap-select/dist/css/bootstrap-select.min.css';
// import '/imports/style/selectPickerCorrections.css';
import './multinamedselect.html';


Template.data_multinamedselect.events({
  'click .event_dataToggleValue': async function(event, template) {
    stopEvent(event, template, this);
    const value = this.val;
    if(this.value && !!~this.value.indexOf(value)){
      await template.data.kickback.remove(value);
    }else{
      await template.data.kickback.add(value);
    }
  },
  'click .event_selectAllValues': async function(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.set((template.data.type.values && template.data.type.values.length > 0 && template.data.type.values) || []);
  },
  'click .event_selectNoValues': async function(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.set([]);
  },
});
Template.edit_multinamedselect.events({
  "click .event_toggleDefaultValue": function(event, template) {
    stopEvent(event, template, this);
    const value = event.target.value;
    if(template.data.type.defVal && !!~template.data.type.defVal.indexOf(value)){
      Meteor.callWithLock("removeSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(651));
    }else{
      Meteor.callWithLock("addSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(652));
    }
  }
});

Template.search_multinamedselect.events({"change .event_searchValue": FieldEvents.updateSearchFieldEvents_fn});


Template.settings_multinamedselect.events({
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
    const value = this.value.toString();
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

        const labels = template.data.type.labels || {};
        const editLang = Session.get("editLang"+template.data.app._id) || template.data.app.lang || Locale.getLanguage() || Locale.defaultLanguage;
        debugger;
        if(editLang){
          if(!labels[editLang]) labels[editLang] = {};
          if(!labels[editLang][value]){
            labels[editLang][value] = value;
            await Meteor.callWithLockAsync("updateSetting", "type", template.data.type._id, "labels", labels);
          }
        }
      }catch(error){
        processError(error,168);
      }
    }
  },
  "focus/blur/change/input .event_valueNamechanged": throttleInput(async function updatdataFieldEvent(event, template) {
    stopEvent(event, template, this);

      const labels = template.data.type.labels || {};
      const editLang = Session.get("editLang"+template.data.app._id) || template.data.app.lang || Locale.getLanguage() || Locale.defaultLanguage;
      if(editLang){
        if(!labels[editLang]) labels[editLang] = {};
        labels[editLang][this.value] = event.target.value;
        Meteor.callWithLock("updateSetting", "type", template.data.type._id, "labels", labels, processErrorLoc(578));
      }else{
        console.error("Edit Language not found, not saving value", labels, event.target.value);
      }

  }, {focus: lockField, blur: unlockField}),
  'change .event_setHideDefault': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.hideDefault", !(template.data.type.opts && template.data.type.opts.hideDefault), processErrorLoc(589));
  },
});

Template.settings_multinamedselect.onRendered(function() {
  const instance = this;
	instance.$('.sortableValues').sortable({
    items: ".sortableValue",
	  handle: ".handle_moveValue",
	  stop: function (event, ui){
      let newPos = -1;
      // get the dragged html element and the one before
      const element = ui.item.get(0);
      const newParent = element.parentElement;
      const before = ui.item.prev().get(0);
      const type = Blaze.getData(newParent).type;
      const values = type.values;
      if(before) {
        const beforeElementData = Blaze.getData(before);
        newPos = values.indexOf(beforeElementData.value);
        console.log("beforeData", beforeElementData, newPos);
      }
      const elementData = Blaze.getData(element);
      const oldPos = values.indexOf(elementData.value);
      console.log("elementData", elementData);
      if(newPos <= oldPos) newPos++;
      console.log("reorder", values, newPos, oldPos);
      values.splice(newPos, 0, values.splice(oldPos, 1)[0]);
      Meteor.callWithLock("updateSetting", "type", type._id, "values", values, processErrorLoc(170));
	  }
	});
});
