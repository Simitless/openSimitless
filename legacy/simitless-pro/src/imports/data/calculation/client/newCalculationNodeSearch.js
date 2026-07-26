import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Random } from 'meteor/random';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './newCalculationNodeSearch.html';


Template.newCalculationNodeSearch.onCreated(function(){
  this.currFilters = new ReactiveVar((this.data.currFn && this.data.currFn.filter) || []);
  this.currTypeId = new ReactiveVar(this.data.currFn && this.data.currFn.typeId);

  this.autorun(()=>{
    const context = Template.currentData();
    this.currFilters.set((context.currFn && context.currFn.filter) || []);
    this.currTypeId = new ReactiveVar(context.currFn && context.currFn.typeId);
  });
});

Template.newCalculationNodeSearch.helpers({
  updateFilterSearch: function(currFilters){
    return {
      filter: currFilters.get(),
      update: function(field, values){
        currFilters.set(values);
      }
    };
  },
});

Template.newCalculationNodeSearch.events({
  'click .event_saveFilters': async function(event, template){
    stopEvent(event, template, this);
    template.$(".select_valueForm").addClass('active');
    const fnKey = template.data.availFunct.key;
    const calculatedType = template.data.type;
    const id = template.data.id;
    const parentFormulaId = template.data.parentId;
    const argPosition = template.data.argPosition;

    // console.log("event_saveFilters", {
    //   fnKey, calculatedType, id, parentFormulaId, argPosition, template
    // });

    let fnItem = null;
    if(id){ // replace existing
      fnItem = _.findWhere(calculatedType.formula, {id: id});
      try{
        console.log("remove item", fnItem);
        await Meteor.callWithLockAsync("removeSetting","type", calculatedType._id, "formula", fnItem);
      }catch(error){
        processError(error,647);
        return;
      }
      fnItem.op = fnKey;
      fnItem.typeId = template.currTypeId.get();
      fnItem.filter = template.currFilters.get();

    }else{ // new function
      fnItem = {
        id: "calc"+Random.id(),
        op: fnKey,
        typeId: template.currTypeId.get(),
        filter: template.currFilters.get(),
        elem: [],
      };

      if(parentFormulaId){ // add to parent if there is one
        const parentItem = _.findWhere(calculatedType.formula, {id: parentFormulaId});
        try{
          await Meteor.callWithLockAsync("removeSetting","type", calculatedType._id, "formula", parentItem);
        }catch(error){
          processError(error,648);
          return;
        }
        if(typeof argPosition != "undefined" && argPosition != null){
          parentItem.elem[argPosition] = fnItem.id;
        }else{
          parentItem.elem.push(fnItem.id);
        }
        try{
          await Meteor.callWithLockAsync("addSetting","type", calculatedType._id, "formula", parentItem);
        }catch(error){
          processError(error,649);
          return;
        }
      }else{ // else mark as root item
        fnItem.root = true;
      }
    }

    try{
      console.log("save filters", fnItem);
      await Meteor.callWithLockAsync("addSetting","type", calculatedType._id, "formula", fnItem);
    }catch(error){
      processError(error,650);
      return;
    }

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.hideAll();
  }
});


Template.searchMainTypeLister.events({
  'click .event_selectSearchType': function(event, template){
    stopEvent(event, template, this);
    $('.dropdown-menu.show').removeClass('show');
    if(template.data.currTypeId.get() != template.data.type._id){
      template.data.currTypeId.set(template.data.type._id);
      template.data.currFilters.set([]);
    }
  }
})
