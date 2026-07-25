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
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import './indexselect.html';

const maxVals = 100;
const genSpread = function(type){
  const labels = type.labels; // for reactivity of screen when labels change
  const spread = [];
  if(type.opts){
    for (let i = type.opts.min; i <= type.opts.max; i++) {
      spread.push(i);
    }
  }
  return spread;
}

Template.data_indexselect.helpers({genSpread, maxVals});
Template.edit_indexselect.helpers({genSpread, maxVals});
Template.search_indexselect.helpers({genSpread, maxVals});
Template.settings_indexselect.helpers({genSpread, maxVals});


Template.data_indexselect.events({"change .event_dataValue": FieldEvents.updatdataFieldEventMap_fn});
Template.edit_indexselect.events({"change .event_typeDefaultValue": FieldEvents.updateDefaultValueEventMap_fn});
Template.search_indexselect.events({"change .event_searchValue": FieldEvents.updateSearchFieldEvents_fn});

Template.settings_indexselect.onCreated(function(){
  this.forceRedraw = new ReactiveVar(true);
});

Template.settings_indexselect.events({
  "click .event_exportValues": async function(event, template){
    stopEvent(event, template, this);
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.alert({
      size: "medium",
      message: '<pre>'+ JSON.stringify(template.data.type.labels, null, 2)+'</pre>',
      backdrop: undefined,
    });
  },
  "click .event_importValues": async function(event, template){
    stopEvent(event, template, this);
    const type = template.data.type;
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt(Locale.translate('data_fields_paste_list_values'), function(result) {
      if (result && result.length > 0) {
        const arrayvalues = result.split(";");
        const labels = type.labels || {};
        const lang = Locale.currentEditLanguage(template.data.app);
        const startIndex = type.opts.max;
        let newMax = startIndex;
        for (let i = 0; i < arrayvalues.length; i++) {
          if((newMax-type.opts && newMax-type.opts.min) <= maxVals){
            if(!labels[lang]) labels[lang] = {};
            labels[lang][startIndex+i+1] = arrayvalues[i].trim();
            newMax++;
          }
        }
        Meteor.callWithLock("updateSetting", "type", type._id, ['labels','opts.max'], [labels, newMax], processErrorLoc(166));
      }
    });
  },
  "click .event_deleteSelectedValue": function(event, template){
    stopEvent(event, template, this);
    const type = template.data.type;
    const indexToRemove = this.val;
    if(indexToRemove <= (type.opts && type.opts.max) && indexToRemove >= (type.opts && type.opts.min)){
      const lang = Locale.currentEditLanguage(template.data.app);
      new Confirmation({
        message: Locale.translate('data_fields_delete_value_confirm', {value: type.labels[lang][this]}),
        title: Locale.translate('data_fields_delete_value_confirm_title'),
        cancelText: Locale.translate('button_cancel'),
        okText: Locale.translate('button_delete'),
        success: false // whether the button should be green or red
      }, (result) => {
        if (result){
          const labels = type.labels || {};
          const allLangs = _.union([lang], [template.data.app.lang], template.data.app.langs || []);
          for (let i = 0; i < allLangs.length; i++) {
            if(labels[allLangs[i]]){
              for (let j = indexToRemove; j <= type.opts.max-1; j++) {
                  labels[allLangs[i]][j] = labels[allLangs[i]][j+1];
              }
              delete labels[allLangs[i]][type.opts.max];
            }
          }
          Meteor.callWithLock("updateSetting", "type", type._id, ['labels','opts.max'], [labels, type.opts.max-1], processErrorLoc(416));
        }
      });
    }
  },
  "submit .event_newValue": async function(event, template){
    stopEvent(event, template, this);
    const value = template.data.type.opts.max+1;
    if(!s.isBlank(value)){
      try{
        await Meteor.callWithLockAsync("updateSetting", "type", template.data.type._id, 'opts.max', value);

        const labels = template.data.type.labels || {};
        const editLang = Session.get("editLang"+template.data.app._id) || template.data.app.lang || Locale.getLanguage() || Locale.defaultLanguage;
        if(editLang){
          if(!labels[editLang]) labels[editLang] = {};
          if(!labels[editLang][value]){
            labels[editLang][value] = ''+value;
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
      const editLang = Locale.currentEditLanguage(template.data.app);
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
  'focus/blur/change/input .event_setMin': throttleInput(function setMin(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && template.data.type.opts.min != event.target.value)){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.min", Math.max(event.target.value, 0), processErrorLoc(391));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_setMax': throttleInput(function setMax(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && template.data.type.opts.max != event.target.value)){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.max", Math.min(event.target.value, 100), processErrorLoc(392));
    }
  }, {focus: lockField, blur: unlockField}),
});

Template.settings_indexselect.onRendered(function() {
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
      const labels = type.labels || {};;
      if(before) newPos = Blaze.getData(before).val;
			const oldPos = Blaze.getData(element).val;
      if(newPos <= oldPos) newPos++;
      else
      console.log("reorderIndex", {labels:labels.en, oldPos, newPos});
      if(newPos != oldPos){
        const lang = Locale.currentEditLanguage(instance.data.app);
        const allLangs = _.union([lang], [instance.data.app.lang], instance.data.app.langs || []);
        const movement = (newPos < oldPos)? -1 : 1; // run forward or backwards
        for(let i = 0; i < allLangs.length; i++){
          if(labels[allLangs[i]]){
            const itemToMove = labels[allLangs[i]][oldPos];
            for(let j = oldPos; (newPos < oldPos)? (j >= newPos) : (j <= newPos); j=j+movement){
              labels[allLangs[i]][j] = labels[allLangs[i]][j+movement];
            }
            labels[allLangs[i]][newPos] = itemToMove;
          }
        }
      }

      instance.forceRedraw.set(false); // Hack this for now as the reactivity was not working for this list somehow...
      Meteor.callWithLock("updateSetting", "type", type._id, "labels", labels, (error, result)=>{
        processError(error, 170);
        Meteor.setTimeout(()=>{
          instance.forceRedraw.toggle(true);
        },100);
      });
	  }
	});
});
