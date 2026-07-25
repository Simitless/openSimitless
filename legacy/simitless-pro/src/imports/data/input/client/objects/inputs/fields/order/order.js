import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types } from '/imports/database/collections/types.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './order.html';

//console.log("LOAD order.js");

Template.data_order.onCreated(function(){
  this.editable = new ReactiveVar(false);
});

function filterNumber(event, template) {
  event.target.value = event.target.value.replace(/[^0-9]/g,'');
}

Template.data_order.events({
  "input input[type='number']": filterNumber,
  "focus/blur/change/input .event_dataValue": throttleInput(async function updatdataFieldEventMap(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update(event.target.value);
  }, {focus: lockField, blur: unlockField}),
  'click .event_changeOrder': function(event, template){
    stopEvent(event, template, this);
    template.editable.set(template.data.editable && !template.editable.get()); // if editable, toggle editable in interface, else always false
    Meteor.setTimeout(()=>{
      template.$('.event_dataValue').select();
    }, 250);
  }
});


Template.order_navigate.onCreated(function(){
  this.autorun(() => {
    const context = Template.currentData();
    if(!context.inline && context.parent && context. type){
      this.subscription = this.subscribe("data.sibling.display",
        context.parent.typeId,
        (context.parent.prts && context.parent.prts.length > 0 && context.parent.prts[context.parent.prts.length-1]) || null,
        context.parent._id,
        context.type._id
      );
    }
  });
});

function getNextData(data, orderFieldId, value){
  const filter = {typeId: data.typeId, [orderFieldId]: {$gt: value}};
  if(data.prts && data.prts.length > 0) filter.prts = data.prts[data.prts.length-1];
  return DataManager.getCollection(data.typeId).findOne(filter, {sort: {[orderFieldId]: 1}});
}

function getpreviousData(data, orderFieldId, value){
  if(value > 0){
    const filter = {typeId: data.typeId, [orderFieldId]: {$lt: value}};
    if(data.prts && data.prts.length > 0) filter.prts = data.prts[data.prts.length-1];
    return DataManager.getCollection(data.typeId).findOne(filter, {sort: {[orderFieldId]: -1}});
  }
}


Template.order_navigate.helpers({ getNextData, getpreviousData });


Template.order_navigate.events({
  // 'focus/blur/change/input .event_goToPopup': throttleInput(async function updatdataFieldEventMap(event, template) {
  //   stopEvent(event, template, this);
  //
  // }),
  'click .event_openPreviousPopup': function(event, template){
    if(Router.getQueryParam('data')){
      stopEvent(event, template, this);
      const previousData = getpreviousData(template.data.parent, template.data.type._id, template.data.value)

      const button = template.$(".event_openPreviousPopup");
      const prevButtonContent = deactivatebutton(button);

      Meteor.defer(()=>{ // double end-stack event method to ensure blur events are processed in the forme before we move address
        Meteor.setTimeout(()=>{
          reactivatebutton(button, prevButtonContent);
          const type = Types.findOne({_id: template.data.parent.typeId});
          goToEditRecord({
            app: template.data.app,
            type,
            dataId: previousData._id,
            mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
            tab: template.data.type.tab? template.data.type._id: null,
            pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
          });
        },100);
      });
    }
  },
  'click .event_openNextPopup': function(event, template){
    if(Router.getQueryParam('data')){
      stopEvent(event, template, this);
      const nextData = getNextData(template.data.parent, template.data.type._id, template.data.value);

      const button = template.$(".event_openNextPopup");
      const prevButtonContent = deactivatebutton(button);

      Meteor.defer(()=>{ // double end-stack event method to ensure blur events are processed in the forme before we move address
        Meteor.setTimeout(()=>{
          reactivatebutton(button, prevButtonContent);
          const type = Types.findOne({_id: template.data.parent.typeId});
          goToEditRecord({
            app: template.data.app,
            type,
            dataId: nextData._id,
            mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
            tab: template.data.type.tab? template.data.type._id: null,
            pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
          });
        },100);
      });
    }
  },
});

Template.edit_order.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(FieldEvents.updateDefaultValueEventMap_fn, {focus: lockField, blur: unlockField})
});

Template.search_order.events({
  "input input[type='number']": filterNumber,
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn),
});



// Template.settings_order.events({
//   'change .event_toggleOption': function(event, template){
//     stopEvent(event, template, this);
//     if(template.data && template.data.type && template.data.type.opts && template.data.type.opts.columns && !!~template.data.type.opts.columns.indexOf(event.target.value)){
//       Meteor.callWithLock("removeSetting", "type", template.data.type._id, "opts.columns", event.target.value, processErrorLoc(200));
//     }else{
//       Meteor.callWithLock("addSetting", "type", template.data.type._id, "opts.columns", event.target.value, processErrorLoc(201));
//     }
//   },
// });
