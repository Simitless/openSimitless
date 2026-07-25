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
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import sortable from 'jquery-ui-sortable';
import '/imports/data/input/client/objects/inputs/fields/text/text.js';
import './tags.html';
import '../tags.css';
import '/imports/style/glowBox.css';
import '/imports/style/textOverflow.css';

Template.data_tags.onCreated(function(){
  this.newValueInput = new ReactiveVar(false);
  this.existingValueEdit = new ReactiveVar();
});

Template.data_tags.helpers({
  tagClass: (parent, type, item) => {
    if(type.opts && _.isString(item) && item.length > type.opts.maxchar){
      return 'badge-danger';
    }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
      if(FilterTools.validateConstraints(type, item) && FilterTools.validateValueConstraints(parent, type, item)) return 'badge-success';
      else return 'badge-danger';
    }else return 'badge-primary';
  },
  inputAction: (instance, kickback, type, parent, array)=>{
    return {
      save: async (value)=>{
        if(!_.isEmpty(value)){
          if(type.opts && ((_.isArray(array) && array.length >= type.opts.maxtags) || (_.isString(value) && value.length > type.opts.maxchar))){
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            if(await FilterTools.validateUniqueness(type, parent._id, value) && FilterTools.validateConstraints(type, value) && FilterTools.validateValueConstraints(parent, type, value)) await kickback.add(value, true);
          }else await kickback.add(value, true);
        }
      },
      isValid: async (value) =>{
        if(!_.isEmpty(value)){
          if(type.opts && ((_.isArray(array) && array.length >= type.opts.maxtags) || (_.isString(value) && value.length > type.opts.maxchar))){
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
      dismiss:async ()=>{
        instance.newValueInput.set(false);
      }
    };
  },
  editAction: (instance, kickback, type, parent, currentItem, array)=>{
    return {
      save: async (value)=>{
        if(!_.isEmpty(value)){
          if(type.opts && _.isString(value) && value.length > type.opts.maxchar){
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            if(await FilterTools.validateUniqueness(type, parent._id, value) && FilterTools.validateConstraints(type, item) && FilterTools.validateValueConstraints(parent, type, item)){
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
          if(type.opts && _.isString(value) && value.length > type.opts.maxchar){
            return false;
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            return (await FilterTools.validateUniqueness(type, parent._id, value) && FilterTools.validateConstraints(type, value) && FilterTools.validateValueConstraints(parent, type, value))
          }else return true;
        }
        return false;
      },
      delete: async ()=>{
        await kickback.remove(currentItem);
      },
      dismiss: async ()=>{
        instance.existingValueEdit.set(null);
      }
    };
  }
});

Template.data_tags.onRendered(function () {
  this.$('.sortableListTags').sortable({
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

Template.data_tags.events({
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

Template.singleTextFieldWrapperToArray.onCreated(async function(){
  this.newValue = new ReactiveVar();
  this.isValid = new ReactiveVar(false);

  this.autorun(async () => {
    const newValue = this.newValue.get(); // autorun works only on reactive sources before the first await
    // console.log("singleTextFieldWrapperToArray check isValid", this.newValue.get(), await this.data.callbacks.isValid(this.newValue.get()));
    this.isValid.set(await this.data.callbacks.isValid(newValue));
  });
});

Template.singleTextFieldWrapperToArray.helpers({
  getCallbacks: (instance)=>{
    return { update: (newValue)=>{ instance.newValue.set(newValue); } };
  }
});

Template.singleTextFieldWrapperToArray.onRendered(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    Meteor.setTimeout(()=>{
      this.$('input').focus();
    }, 200);
  });
});

Template.singleTextFieldWrapperToArray.events({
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

Template.edit_tags.onCreated(function(){
  this.newValueInput = new ReactiveVar(false);
  this.existingValueEdit = new ReactiveVar();
});

Template.edit_tags.helpers({
  tagClass: (type, item) => {
    if(type.opts && _.isString(item) && item.length > type.opts.maxchar){
      return 'badge-danger';
    }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
      if(FilterTools.validateConstraints(type, item)) return 'badge-success';
      else return 'badge-danger';
    }else return 'badge-primary';
  },
  inputAction: (instance, type, array)=>{
    return {
      save: (value)=>{
        if(!_.isEmpty(value)){
          if(type.opts && ((_.isArray(array) && array.length >= type.opts.maxtags) || (_.isString(value) && value.length > type.opts.maxchar))){
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            if(FilterTools.validateConstraints(type, value))
              Meteor.callWithLock("addSetting", "type", type._id, "defVal", value, true, processErrorLoc(188));
          }else Meteor.callWithLock("addSetting", "type", type._id, "defVal", value, true, processErrorLoc(458));
        }
      },
      isValid: (value) =>{
        if(!_.isEmpty(value)){
          if(type.opts && ((_.isArray(array) && array.length >= type.opts.maxtags) || (_.isString(value) && value.length > type.opts.maxchar))){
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
          if(type.opts && _.isString(value) && value.length > type.opts.maxchar){
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
            if(FilterTools.validateConstraints(type, item)){
              for (var i = 0; i < array.length; i++) { if(array[i] == currentItem){ array[i] = value; break; } } // replace old value by new one in the existing array
              Meteor.callWithLock("updateSetting", "type", type._id, "defVal", array, processErrorLoc(466));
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
          if(type.opts && _.isString(value) && value.length > type.opts.maxchar){
            return false;
          }else if(type.constFilt && type.constFilt.length > 0 || type.valFilt && type.valFilt.length > 0){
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

Template.edit_tags.onRendered(function () {
  this.$('.sortableListTags').sortable({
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

Template.edit_tags.events({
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
    const type =  Types.findOne({_id: template.data.parent.typeId});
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



Template.search_tags.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn, {focus: lockField, blur: unlockField}),
});

Template.settings_tags.events({
  'focus/blur/change/input .event_setMaxChar': throttleInput(function setMaxChar(event, template){
    stopEvent(event, template, this);
    const value = (event.target.value && !s.isBlank(event.target.value) && event.target.value <= 250)? event.target.value: 150;
    if(template.data && template.data.type && template.data.type.opts && template.data.type.opts.maxchar != value){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.maxchar", value, processErrorLoc(395));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_setMaxTags': throttleInput(function setMaxTags(event, template){
    stopEvent(event, template, this);
    const value = (event.target.value && !s.isBlank(event.target.value) && event.target.value <= 500)? event.target.value: 100;
    if(template.data && template.data.type && template.data.type.opts && template.data.type.opts.maxtags != value){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.maxtags", value, processErrorLoc(396));
    }
  }, {focus: lockField, blur: unlockField}),
});
