import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { makeShowableValFromObject } from '/imports/data/input/client/tools/makeShowableVal.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { Types } from '/imports/database/collections/types.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import Confirmation from '/imports/tools/client/confirmation/';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/userProfileLink/userProfileLink.js';
import '/imports/tools/client/templateImport/';
import '/imports/data/input/client/templates/filterExplain.js';
import '/imports/data/input/client/actions/bulkSelectControls.js';
import '/imports/data/calculation/client/calcExplain.js';
import '/imports/data/input/client/templates/columnLabel.js';
import '/imports/data/input/client/templates/inlineFieldLoader.js';
import './table.css';
import './table.html';
import '/imports/style/delay.css';

//console.log("LOAD table.js");

export function tableOnCreated() {
  const instance = this;

  //organize the sorting
  instance.colOnlyOneSort = new ReactiveVar(false);
  instance.colSortExplicit = {};
  instance.colSortOrder = {};
  instance.colSortDirection = {};
  instance.colHidden = {};
  instance.limit = new ReactiveVar(10);

  if(instance.data.selectMode){
    instance.selectMode = new ReactiveVar(instance.data.selectMode);
    instance.selected = instance.data.currentSelection || new ReactiveVar(instance.data.selected);
    instance.autorun(()=>{
      const context = Template.currentData();
      instance.selectMode.set(context.selectMode);
      instance.selected.set(context.selected);
    });
  }else{
    instance.bulkSelectMode = new ReactiveVar(false);
    instance.bulkSelected = new ReactiveVar([]);
    // instance.dataCount = new ReactiveVar(0);
    // instance.autorun(()=>{
    //   const context = Template.currentData();
    //   instance.bulkSelectMode.set(instance.bulkSelectMode.get() && (context.dataContent && ((context.dataContent.hasOwnProperty("length") && context.dataContent.length > 0) || (context.dataContent.count && context.dataContent.count() > 0)))); // hide bar if all data is deleted
    //   instance.dataCount.set(context.dataContent && ((context.dataContent.hasOwnProperty("length") && context.dataContent.length) || (context.dataContent.count && context.dataContent.count())) || 0);
    // });
  }

  instance.autorun(() => {
    const context = Template.currentData();
    if(context.search && context.search.limit && context.search.limit > 0){
      instance.limit.set(context.search.limit);
    }
  });

  instance.autorun(() =>{
    const context = Template.currentData();
    SimLog.findIn(context && context.type && context.type.sub, context && context.type && context.type.prts);

    // find out sorting details
    const columnsSort = _.union(
      ((context && context.type && context.type.sub)? Types.find({ _id: {$in: context.type.sub}},{sort:{order: 1}}).map( (type) => { return type._id}):[]),
      ((context && context.type && context.type.prts)? Types.find({ _id: {$in: context.type.prts}}).map( (type) => { return type._id}):[]),
      ["displ", "on", "by", "mod", "modby"]
    );
    const parseSort = (context.search && context.search.sort)? context.search.sort : FilterTools.defaultSortFilter;
    instance.colOnlyOneSort.set(parseSort.length <= 1);

    for(let s = 0; s < columnsSort.length; s++){
      let used = false;
      for(let t = 0; t < parseSort.length; t++){
        if(columnsSort[s] ==  parseSort[t][0]){
          instance.colSortOrder[columnsSort[s]]? instance.colSortOrder[columnsSort[s]].set(t): instance.colSortOrder[columnsSort[s]] = new ReactiveVar(t);
          instance.colSortExplicit[columnsSort[s]]? instance.colSortExplicit[columnsSort[s]].set(true): instance.colSortExplicit[columnsSort[s]] = new ReactiveVar(true);
          const colSortDirVal = (parseSort[t][1] == -1)? -1: (parseSort[t][1] == 1)? 1:  parseSort[t][1];
          instance.colSortDirection[columnsSort[s]]? instance.colSortDirection[columnsSort[s]].set(colSortDirVal) : instance.colSortDirection[columnsSort[s]] = new ReactiveVar(colSortDirVal);
          used = true;
        }
      }
      if(!used){
        instance.colSortOrder[columnsSort[s]]? instance.colSortOrder[columnsSort[s]].set(parseSort.length + s): instance.colSortOrder[columnsSort[s]] = new ReactiveVar(parseSort.length + s);
        instance.colSortExplicit[columnsSort[s]]? instance.colSortExplicit[columnsSort[s]].set((parseSort.length+s == 0) || false): instance.colSortExplicit[columnsSort[s]] = new ReactiveVar((parseSort.length+s == 0) || false);
        instance.colSortDirection[columnsSort[s]]? instance.colSortDirection[columnsSort[s]].set(1) : instance.colSortDirection[columnsSort[s]] = new ReactiveVar(1); // TODO change default based on type? (date -1, alpha 1, number 1,...)
      }
    }

    // find out hidden columns details
    const columnsHidden = _.union(
      ((context && context.type && context.type.sub)?Types.find({ _id: {$in: context.type.sub}},{sort:{order: 1}}).map( (type) => { return type._id}):[]),
      ((context && context.type && context.type.prts)?Types.find({ _id: {$in: context.type.prts}}).map( (type) => { return type._id}):[]),
      ["displ", "on", "by", "mod", "modby"]
    );
    const parseColumns = (context.search && context.search.columns && context.search.columns.length> 0)? context.search.columns: ["displ"];

    for(let s = 0; s < columnsHidden.length; s++){
      let used = false;
      for(let t = 0; t < parseColumns.length; t++){
        if(columnsHidden[s] ==  parseColumns[t]){
          instance.colHidden[columnsHidden[s]]? instance.colHidden[columnsHidden[s]].set(true): instance.colHidden[columnsHidden[s]] = new ReactiveVar(true);
          used = true;
        }
      }
      if(!used){
        instance.colHidden[columnsHidden[s]]? instance.colHidden[columnsHidden[s]].set(false): instance.colHidden[columnsHidden[s]] = new ReactiveVar(false);
      }
    }
  });
};

Template.table.onCreated(tableOnCreated);

export const tableHelpers = {
  getParentTypes: function(type, colHidden){
    const columnsParents = [];
    if(type.prts){
      for (let i = 0; i < type.prts.length; i++) {
        const parentId = type.prts[i];
        const foundParent = !!colHidden[parentId].get() && Types.findOne({_id: parentId}, {fields: {_id: 1, i18n: 1, appId: 1, as: 1}});
        if(foundParent){
          foundParent.parentIndex = i;
          columnsParents.push(foundParent);
        }
      }
    }
    return columnsParents;
  },
  isVisibleColumn: function(columnId){
    return Template.instance().colHidden[columnId].get();
  }
};
Template.table.helpers(tableHelpers);


export const tableEvents = {
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+((template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && template.data.type.prts[0]) || template.data.type._id)});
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
  'click .event_deleteTableData': function(event, template){
    stopEvent(event, template, this);
    const currentData = this;

    new Confirmation({
      message: (!s.isBlank(currentData.displ))? Locale.translate('data_delete_confirm_value' ,{displ: currentData.displ}) : Locale.translate('data_delete_confirm') ,
      title: Locale.translate('data_delete_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, function (result) {
      if(result) Meteor.callWithLock("deleteData", currentData.typeId, currentData._id, processErrorLoc(199));
    });
  },
};
Template.table.events(tableEvents);

Template.tableCellEdit.events({
  'click .event_addToBulkSelect': function(event, template){
    stopEvent(event, template, this);
    template.data.bulkSelected.toggleInArray(template.data.dataItem._id);
  },
  'click .event_openDataPopup': function(event, template){
    stopEvent(event, template, this);
    const element = event.currentTarget;
    const coords = element.getBoundingClientRect();
    const mode = template.data.type.popMode;

    // console.log(
    //   "mode",
    //   (mode && (mode == 'edit' && 'edit' || mode == 'view' && 'view')),
    //   (((event.clientX - coords.x) - ((coords.width - coords.height)/2)) < (coords.height - (event.clientY - coords.y)))? 'view': 'edit',
    //   (mode && (mode == 'edit' && 'edit' || mode == 'view' && 'view'))
    //         || ((((event.clientX - coords.x) - ((coords.width - coords.height)/2)) < (coords.height - (event.clientY - coords.y)))? 'view': 'edit')
    // );

    goToEditRecord({
      app: template.data.app,
      type: template.data.type,
      dataId: template.data.dataItem._id,
      mode: (mode && (mode == 'edit' && 'edit' || mode == 'view' && 'view'))
            || ((((event.clientX - coords.x) - ((coords.width - coords.height)/2)) < (coords.height - (event.clientY - coords.y)))? 'view': 'edit'),
      tab: null,
    });
  },
});

Template.tableCellParent.onCreated(function() {
  const template = this;
  template.autorun(() => {
    if(template.data && template.data.dataItem && template.data.dataItem.prts && template.data.parentType && (template.data.parentType.parentIndex || template.data.parentType.parentIndex == 0)){
      template.subscription = Data.mutualizedDisplayValueSubscription.subscribe(template, template.data.parentType._id, template.data.dataItem.prts[this.data.parentType.parentIndex]);
      // this.subscription = this.subscribe('data.display', this.data.parentType._id, this.data.dataItem.prts[this.data.parentType.parentIndex]);
      // console.log("template.subscription", template.subscription);
    }
  });
});

Template.tableCellParent.helpers({
  loadData(dataItem, parentType){
    if(dataItem && dataItem.prts && parentType && parentType._id){
      SimLog.findIn(dataItem.prts);
      return DataManager.getCollection(parentType._id).findOne({_id: {$in: dataItem.prts}, typeId: parentType._id});
    }
  },
});

Template.tableCellParent.events({
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: Types.findOne({_id: this.data.typeId}),
      dataId: this.data._id,
      mode: 'view',
      tab: null
    });
  },
});

export const tableBulkSelectEvents = {
  'click .event_enableBulkSelect': function(event, template){
    stopEvent(event, template, this);
    template.data.bulkSelectMode.toggle();

    // if(template.data.bulkSelectMode.get()){
    //   const selected = template.data.bulkSelected.get();
    //   console.log("ENABLE", selected, template.data.search.ids);
      // if(template.data.search && template.data.search.ids && template.data.search.ids.length > 0 && (!selected || selected.length <= 0)){
      //   template.data.bulkSelected.set(template.data.search.ids);
      // }
    // }

    // Meteor.setTimeout(()=>{
    //   // scrool by the height of the toolbox to maintain table in position
    //   scrollBy(0, ($('.target_bulkActions').height() || 0)*((template.data.bulkSelectMode.get())?1:-1));
    // }, 100);
  },
}
Template.tableBulkSelectHeader.events(tableBulkSelectEvents);


Template.tableCellSelect.events({
  "click .event_toggleSelectTableData": async function(event, template){
    stopEvent(event, template, this);
    const currentDataId = template.data.dataItem._id;
    const selectMode = template.data.selectMode.get();
    const selected = template.data.selected.get();

    if(selectMode == "one"){
      if(selected == currentDataId){
        await template.data.selectCallbacks.select(null);
      }else{
        template.data.selected.set(currentDataId);
        await template.data.selectCallbacks.select(currentDataId);
      }
    }else if(selectMode == "multi"){
      const arraySelected = (selected && selected.length > 0 && !_.isArray(selected) )? [_.clone(selected)] : _.clone(selected); // make sure we clone the current value before changing it as most of the time, the callback will be doing a difference check and if not, we might update the "reference" value in memory instead of just the return value
      if(arraySelected && !!~arraySelected.indexOf(currentDataId)){
        const valueToSave = arraySelected.filter(s => s != currentDataId);
        template.data.selected.set(valueToSave);
        await template.data.selectCallbacks.select(valueToSave);
      }else{
        if(arraySelected && _.isArray(arraySelected)){
          arraySelected.push(currentDataId);
          template.data.selected.set(arraySelected)
          await template.data.selectCallbacks.select(arraySelected);
        }else{
          template.data.selected.set([currentDataId]);
          await template.data.selectCallbacks.select([currentDataId]);
        }
      }
    }

  },
});

Template.settings_table.events({
  'change .event_toggleOption': function(event, template){
    stopEvent(event, template, this);
    if(template.data && template.data.type && template.data.type.opts && template.data.type.opts.columns && !!~template.data.type.opts.columns.indexOf(event.target.value)){
      Meteor.callWithLock("removeSetting", "type", template.data.type._id, "opts.columns", event.target.value, processErrorLoc(200));
    }else{
      Meteor.callWithLock("addSetting", "type", template.data.type._id, "opts.columns", event.target.value, processErrorLoc(201));
    }
  },
});
