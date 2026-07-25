import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Blaze } from 'meteor/blaze';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { FieldEvents } from '../fieldsEvents.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { Types } from '/imports/database/collections/types.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import sortable from 'jquery-ui-sortable';
import '/imports/data/input/client/objects/inputs/fields/valueselect/valueselect.js';
import './categoriestags.html';
import '../tags.css';
import '/imports/style/glowBox.css';
import '/imports/style/textOverflow.css';

//console.log("LOAD categoriestags.js");

Template.data_categoriestags.onCreated(function(){
  this.newValueInput = new ReactiveVar(false);
  this.existingValueEdit = new ReactiveVar();
});

Template.data_categoriestags.helpers({
  tagClass: (parent, type, item) => {
    if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
      if(FilterTools.validateConstraints(type, item) && FilterTools.validateValueConstraints(parent, type, item)) return 'badge-success';
      else return 'badge-danger';
    }else return 'badge-primary';
  },
  inputAction: (instance, kickback, type, parent, array)=>{
    return {
      save: async (value)=>{
        if(!_.isEmpty(value)){
          if(type.opts && _.isArray(array) && array.length >= type.opts.maxtags){
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            if(await FilterTools.validateUniqueness(type, parent._id, value) && FilterTools.validateConstraints(type, value) && FilterTools.validateValueConstraints(parent, type, value)) await kickback.add(value, true);
          }else await kickback.add(value, true);
        }
      },
      isValid: async (value) =>{
        if(!_.isEmpty(value)){
          if(type.opts && _.isArray(array) && array.length >= type.opts.maxtags){
            return false;
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            return (await FilterTools.validateUniqueness(type, parent._id, value) && FilterTools.validateConstraints(type, value) && FilterTools.validateValueConstraints(parent, type, value));
          }else return true;
        }
        return false;
      },
      // delete: (value)=>{
      //   await kickback.remove(value);
      // },
      dismiss: async ()=>{
        instance.newValueInput.set(false);
      }
    };
  },
  editAction: (instance, kickback, type, parent, currentItem, array)=>{
    return {
      save: async (value)=>{
        if(!_.isEmpty(value)){
          if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            if(await FilterTools.validateUniqueness(type, parent._id, item) && FilterTools.validateConstraints(type, item) && FilterTools.validateValueConstraints(parent, type, item)){
              for (var i = 0; i < array.length; i++) {
                if(array[i] == currentItem){
                  array[i] = value;
                  break;
                }
              }
              await kickback.set(array);
            }
          }else{
            for (var i = 0; i < array.length; i++) {
              if(array[i] == currentItem){
                array[i] = value;
                break;
              }
            }
            await kickback.set(array);
          }
        }else{
          await kickback.remove(currentItem);
        }
      },
      isValid: async (value) =>{
        if(!_.isEmpty(value)){
          if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            return (await FilterTools.validateUniqueness(type, parent._id, value) && FilterTools.validateConstraints(type, value) && FilterTools.validateValueConstraints(parent, type, value))
          }else return true;
        }
        return false;
      },
      delete: async ()=>{
        await kickback.remove(currentItem);
      },
      dismiss:async ()=>{
        instance.existingValueEdit.set(null);
      }
    };
  }
});

Template.data_categoriestags.onRendered(function () {
  this.$('.sortableListCat').sortable({
    items: ".sortableTag",
    handle: ".handle_moveTag",
    stop: async (event, ui) => {
      let order = 0;
      // get the dragged html element and the one before
      const element = ui.item.get(0);
      const before = ui.item.prev().get(0);
      const context = Blaze.getData(element);
      const beforeValue = before && Blaze.getData(before).val
      const toIndex = (beforeValue && (context.value.indexOf(beforeValue)+1) ) || 0;
      const fromIndex = context.value.indexOf(context.val);
      if(fromIndex >= 0 && toIndex >= 0 && toIndex <= context.value.length){
        context.value.splice(toIndex, 0, context.value.splice(fromIndex, 1)[0]);
        await this.data.kickback.set(context.value);
      }
    }
  });
});

Template.data_categoriestags.events({
  'click .event_removeValue': async function(event, template){
    stopEvent(event, template, this);
    await template.data.kickback.remove(this.val);
  },
  'click .event_addValuePopover': function(event, template){
    stopEvent(event, template, this);
    template.newValueInput.set(true);
  },
  'click .event_editValue': function(event, template){
    stopEvent(event, template, this);
    template.existingValueEdit.set(this.val);
  },
  'click .event_clearTags': async function(event, template){
    stopEvent(event, template, this);
    await template.data.kickback.set([]);
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.parent.typeId});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: template.data.parent._id,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: template.data.type.tab? template.data.type._id: null,
      pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
    });
  },
});

Template.singleSelectFieldWrapperToArray.onCreated(async function(){
  this.newValue = new ReactiveVar();
  this.isValid = new ReactiveVar(false);

  this.autorun(async () => {
    const newValue = this.newValue.get(); // reactive works only before await
    // console.log("singleSelectFieldWrapperToArray check isValid", this.newValue.get(), await this.data.callbacks.isValid(this.newValue.get()));
    this.isValid.set(await this.data.callbacks.isValid(newValue));
  });
});

Template.singleSelectFieldWrapperToArray.helpers({
  getCallbacks: (instance)=>{
    return { update: (newValue)=>{ instance.newValue.set(newValue); } };
  },
});

Template.singleSelectFieldWrapperToArray.onRendered(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    Meteor.setTimeout(()=>{
      this.$('input').focus();
    }, 200);
  });
});

Template.singleSelectFieldWrapperToArray.events({
  'submit .event_validateValue': async function(event, template){
    stopEvent(event, template, this);
    if(template.isValid.get()){
      await template.data.callbacks.dismiss();
      await template.data.callbacks.save(template.newValue.get());
    }
  },
  'click .event_deleteValue': async function(event, template){
    stopEvent(event, template, this);
    await template.data.callbacks.delete(template.data.value);
    await template.data.callbacks.dismiss();
  },
  'click .event_dismissEditPopover': async function(event, template){
    stopEvent(event, template, this);
    await template.data.callbacks.dismiss();
  },
});

Template.edit_categoriestags.onCreated(function(){
  this.newValueInput = new ReactiveVar(false);
  this.existingValueEdit = new ReactiveVar();
});

Template.edit_categoriestags.helpers({
  tagClass: (type, item) => {
    if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
      if(FilterTools.validateConstraints(type, item)) return 'badge-success';
      else return 'badge-danger';
    }else return 'badge-primary';
  },
  inputAction: (instance, type, array)=>{
    return {
      save: (value)=>{
        if(!_.isEmpty(value)){
          if(type.opts && _.isArray(array) && array.length >= type.opts.maxtags){
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            if(FilterTools.validateConstraints(type, value))
              Meteor.callWithLock("addSetting", "type", type._id, "defVal", value, true, processErrorLoc(188));
          }else Meteor.callWithLock("addSetting", "type", type._id, "defVal", value, true, processErrorLoc(458));
        }
      },
      isValid: (value) =>{
        if(!_.isEmpty(value)){
          if(type.opts && _.isArray(array) && array.length >= type.opts.maxtags){
            return false
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            return (FilterTools.validateConstraints(type, value));
          }else return true;
        }
        return false;
      },
      dismiss:()=>{
        instance.newValueInput.set(false);
      }
    };
  },
  editAction: (instance, type, currentItem, array)=>{
    return {
      save: (value)=>{
        if(!_.isEmpty(value)){
          if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            if(FilterTools.validateConstraints(type, item)){
              for (var i = 0; i < array.length; i++) { if(array[i] == currentItem){ array[i] = value; break; } } // replace old value by new one in the existing array
              Meteor.callWithLock("updateSetting", "type", type._id, "defVal", array, processErrorLoc(460));
            }
          }else{
            for (var i = 0; i < array.length; i++) { if(array[i] == currentItem){ array[i] = value; break; } } // replace old value by new one in the existing array
            Meteor.callWithLock("updateSetting", "type", type._id, "defVal", array, processErrorLoc(460));
          }
        }else{
          Meteor.callWithLock("removeSetting", "type", type._id, "defVal", currentItem, processErrorLoc(189));
        }
      },
      isValid: (value) =>{
        if(!_.isEmpty(value)){
          if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            return (FilterTools.validateConstraints(type, value))
          }else return true;
        }
        return false;
      },
      delete: ()=>{
        Meteor.callWithLock("removeSetting", "type", type._id, "defVal", currentItem, processErrorLoc(459));
      },
      dismiss:()=>{
        instance.existingValueEdit.set(null);
      }
    };
  }
});

Template.edit_categoriestags.onRendered(function () {
  this.$('.sortableListCat').sortable({
    items: ".sortableTag",
    handle: ".handle_moveTag",
    stop: (event, ui) => {
      let order = 0;
      // get the dragged html element and the one before
      const element = ui.item.get(0);
      const before = ui.item.prev().get(0);
      const context = Blaze.getData(element);
      const beforeValue = before && Blaze.getData(before).val
      const toIndex = (beforeValue && (context.value.indexOf(beforeValue)+1) ) || 0;
      const fromIndex = context.value.indexOf(context.val);
      if(fromIndex >= 0 && toIndex >= 0 && toIndex <= context.value.length){
        context.value.splice(toIndex, 0, context.value.splice(fromIndex, 1)[0]);
        Meteor.callWithLock("updateSetting", "type", context.type._id, "defVal", context.value, processErrorLoc(461));
      }
    }
  });
});

Template.edit_categoriestags.events({
  'click .event_removeValue': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("removeSetting", "type", template.data.type._id, "defVal", this.val, processErrorLoc(462));
  },
  'click .event_addValuePopover': function(event, template){
    stopEvent(event, template, this);
    template.newValueInput.set(true);
  },
  'click .event_editValue': function(event, template){
    stopEvent(event, template, this);
    template.existingValueEdit.set(this.val);
  },
  'click .event_clearTags': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", [], processErrorLoc(463));
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.parent.typeId});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: template.data.parent._id,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: template.data.type.tab? template.data.type._id: null,
      pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
    });
  },
});



Template.search_categoriestags.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn, {focus: lockField, blur: unlockField}),
});

Template.settings_categoriestags.events({
  'focus/blur/change/input .event_setMaxTags': throttleInput(function setMaxTags(event, template){
    stopEvent(event, template, this);
    const value = (event.target.value && !s.isBlank(event.target.value) && event.target.value <= 500)? event.target.value: 100;
    if(template.data && template.data.type && template.data.type.opts && template.data.type.opts.maxtags != value){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.maxtags", value, processErrorLoc(396));
    }
  }, {focus: lockField, blur: unlockField}),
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
              Meteor.callWithLock("addSetting", "type", typeId, "values", val, processErrorLoc(509));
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
  "submit .event_newValue": function(event, template){
    stopEvent(event, template, this);
    const value = event.target.newValue.value;
    if(!s.isBlank(value)){
      Meteor.callWithLock("addSetting", "type", template.data.type._id, "values", value, true, processErrorLoc(168));
      template.find(event.target.newValue).value = "";
    }
  },
  'change .event_setHideDefault': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.hideDefault", !(template.data.type.opts && template.data.type.opts.hideDefault), processErrorLoc(589));
  },
});

Template.settings_categoriestags.onRendered(function() {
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
