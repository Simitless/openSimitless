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
import { Random } from 'meteor/random';
import Confirmation from '/imports/tools/client/confirmation/';
import getUniqueColor from '/imports/tools/uniqueColor.js';
import { getContrastYIQ, isDarkColor, isLightColor } from '/imports/tools/contrastColor.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/style/selectCarousel.css';
import './carouselselect.html';

Template.data_carouselselect.events({
  "click .event_prevValue": async function(event, template) {
    stopEvent(event, template, this);
    console.log("event_prevValue", template.data.value, s.isBlank(template.data.value), template.data.value-1 >= 0);
    if(s.isBlank(template.data.value)) await template.data.kickback.update(template.data.type.values.length);
    else if(template.data.value-1 >= 0) await template.data.kickback.update(template.data.value-1);
    else if(template.data.type.req || !FilterTools.isValueAvailable(template.data.parent, template.data.type, null)) await template.data.kickback.update(template.data.type.values.length-1);
    else await template.data.kickback.update(null);

  },
  "click .event_nextValue": async function(event, template) {
    stopEvent(event, template, this);
    console.log("event_prevValue", template.data.value, s.isBlank(template.data.value), template.data.value+1 <= template.data.type.values.length-1);
    if(s.isBlank(template.data.value)) await template.data.kickback.update(0);
    else if(template.data.value+1 <= template.data.type.values.length) await template.data.kickback.update(template.data.value+1);
    else if(template.data.type.req || !FilterTools.isValueAvailable(template.data.parent, template.data.type, null)) await template.data.kickback.update(0);
    else await template.data.kickback.update(null);
  }
});
Template.edit_carouselselect.events({"change .event_typeDefaultValue": FieldEvents.updateDefaultValueEventMap_fn});
Template.search_carouselselect.events({"change .event_searchValue": FieldEvents.updateSearchFieldEvents_fn});


Template.settings_carouselselect.events({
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
    const value = this.index.toString();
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
    const value = Random.hexString(4);
    //just make it a random id value so that it's migration-compatible with other dropdowns. Value is not used in index selection
    if(!s.isBlank(value)){
      try{
        await Meteor.callWithLockAsync("addSetting", "type", template.data.type._id, "values", value, true);
        template.find(event.target.newValue).value = "";

        const labels = template.data.type.labels || {};
        const editLang = Session.get("editLang"+template.data.app._id) || template.data.app.lang || Locale.getLanguage() || Locale.defaultLanguage;
        if(editLang){
          if(!labels[editLang]) labels[editLang] = {};
          labels[editLang][this.value] = value;
          const fields = ["labels"];
          const values = [labels];

          if(!colors[this.value]){
            colors[this.value] = getUniqueColor('#'+s.dasherize(value), template.data.type._id);
            fields.push('colors');
            values.push(colors);
          }

          await Meteor.callWithLockAsync("updateSetting", "type", template.data.type._id, fields, values);
        }
      }catch(error){
        processError(error,168);
      }
    }
  },
  "focus/blur/change/input .event_valueNamechanged": throttleInput(async function updatdataFieldEvent(event, template) {
    stopEvent(event, template, this);
    const labels = template.data.type.labels || {};
    const colors = template.data.type.colors || {};
    const editLang = Session.get("editLang"+template.data.app._id) || template.data.app.lang || Locale.getLanguage() || Locale.defaultLanguage;
    if(editLang){
      if(!labels[editLang]) labels[editLang] = {};
      labels[editLang][this.value] = event.target.value;
      const fields = ["labels"];
      const values = [labels];

      if(!colors[this.value]){
        colors[this.value] = getUniqueColor('#'+s.dasherize(value), template.data.type._id);
        fields.push('colors');
        values.push(colors);
      }

      Meteor.callWithLock("updateSetting", "type", template.data.type._id, fields, values, processErrorLoc(578));
    }else{
      console.error("Edit Language not found, not saving value", labels, event.target.value);
    }
  }, {focus: lockField, blur: unlockField}),
  "click .event_pickValueColor": async function updatdataFieldEvent(event, template) {
    stopEvent(event, template, this);

    const colors = template.data.type.colors || {};
    const value = this.value;

    import('/imports/tools/client/colorPicker/').then(async ()=>{
      const { bootbox } = await import('/imports/tools/client/bootbox.js');
      const modal = bootbox.prompt({
        size: "small",
        title: "Pick a color",
        className: 'colorPickingBootbox',
        value: colors[value],
        callback: function (color) {
          // console.log("bootbox return", color);
          if(color){
            colors[value] = color;
            // console.log("COLORS", colors);
            Meteor.callWithLock("updateSetting", "type", template.data.type._id, "colors", colors, processErrorLoc(579));
          }
        }
      });
      // https://itsjavi.com/bootstrap-colorpicker/tutorial-Basics.html
      $('div.bootbox.colorPickingBootbox input.bootbox-input').colorpicker({
        format: 'rgb',
        autoInputFallback: false,
        fallbackColor: null,
        useAlpha: false,
        color: colors[value],
        // horizontal : true,
        inline: true,
        container: "div.bootbox.colorPickingBootbox .modal-body .bootbox-form"

        // inline: true,
        // container: true,
      });
    });
  },
  'change .event_setHideDefault': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.hideDefault", !(template.data.type.opts && template.data.type.opts.hideDefault), processErrorLoc(589));
  },
});

Template.settings_carouselselect.onRendered(function() {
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
      if(before) newPos = values.indexOf(Blaze.getData(before));
			const oldPos = values.indexOf(Blaze.getData(element));
      if(newPos <= oldPos) newPos++;
      values.splice(newPos, 0, values.splice(oldPos, 1)[0]);
      Meteor.callWithLock("updateSetting", "type", type._id, "values", values, processErrorLoc(170));
	  }
	});
});
