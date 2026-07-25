import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Types } from '/imports/database/collections/types.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/data/input/client/actions/bulkSelectControls.js';
import '/imports/data/input/client/templates/columnLabel.js';
import '/imports/data/input/client/templates/inlineFieldLoader.js';
import { selectRecords } from '/imports/tools/client/selectRecords.js';
import sortable from 'jquery-ui-sortable';
import '/imports/style/splitBorder.css';
import '../table/table.js';
import '../cards/cards.js';
import '../cards/cards.css';
import './kanbanlist.html';
import './kanbanlist.css';

//console.log("LOAD kanbanlist.js");

// some inspiration from https://www.codeply.com/go/YEFHXEnn0v/bootstrap-kanban

Template.kanbanlist.onCreated(function() {
  const instance = this;

  instance.refreshDisplay = new ReactiveVar(true);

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
    //   instance.dataCount.set(context.dataContent && ((context.dataContent.hasOwnProperty("length") && context.dataContent.length) || (context.dataContent.count && context.dataContent.count())) || null);
    // });

    // instance.autorun(()=>{ // make the bulk select mode tied to the list of selection
    //   instance.bulkSelectMode.set(instance.bulkSelected.get().length > 0);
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
  });

  instance.autorun(() =>{
    const context = Template.currentData();
    SimLog.findIn(context && context && context.type.sub, context && context. type && context.type.prts);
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
});

Template.kanbanlist.onRendered(function () {
  const template = this;
  //TODO if has rights
  template.$('.sortableCardsCategory').sortable({
    connectWith: ".sortableCardsCategory",
    items: ".sortableCard",
    // handle: ".handle_moveCard",
    placeholder: "list-group-item shadow-lg list-group-placeholder",
    stop: async (event, ui) => {
      const element = ui.item.get(0);
      const context = Blaze.getData(element);
      const parentContext = Blaze.getData(ui.item.get(0).parentElement);
      const editingRecord = context.record;

      if(context.autoTaskOrder && context.autoTaskOrder._id && context.search && context.search.sort && context.search.sort[0] && context.search.sort[0][0] && context.autoTaskOrder._id == context.search.sort[0][0]){
        // sorted by order and order exists
        const before = ui.item.prev().get(0);
        const after = ui.item.next().get(0);
        const recordBefore = before && Blaze.getData(before).record;
        const recordAfter = after && Blaze.getData(after).record;
        if(recordBefore && !s.isBlank(recordBefore[context.autoTaskOrder._id])){
          Meteor.callWithLock("updateData", "MCUD18", editingRecord.typeId, editingRecord._id, context.autoTaskOrder._id, Math.max(0, recordBefore[context.autoTaskOrder._id]+1), processErrorLoc(627));
        }else if(recordAfter && !s.isBlank(recordAfter[context.autoTaskOrder._id])){
          Meteor.callWithLock("updateData", "MCUD19", editingRecord.typeId, editingRecord._id, context.autoTaskOrder._id, Math.max(0, recordAfter[context.autoTaskOrder._id]-1), processErrorLoc(628));
        }
        // console.log("order rework", {before, after, recordBefore, recordAfter, orderType: context.autoTaskOrder})
      }
      // sorting ignored, just parent
      if(editingRecord[context.autoCategoryType._id] != parentContext.autoCategoryTypeValue){
        Meteor.callWithLock("updateData", "MCUD17", editingRecord.typeId, editingRecord._id, context.autoCategoryType._id, parentContext.autoCategoryTypeValue, processErrorLoc(626));
      }

      // console.log("sortResults", {event, ui, parentContext, element, context, editingRecord});
      template.refreshDisplay.set(false);
      Meteor.defer(()=>{
        template.refreshDisplay.set(true);
      });
    }
  });
});

Template.kanbanlist.events({
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+((template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && template.data.type.prts[0]) || template.data.type._id)});
  },
  'click .event_enableBulkSelect': function(event, template){
    stopEvent(event, template, this);
    template.bulkSelectMode.toggle();
  },
});


Template.kanbanlistItem.events({
  'click .event_addToBulkSelect': function(event, template){
    stopEvent(event, template, this);
    template.data.bulkSelected.toggleInArray(template.data.record._id);
    // template.bulkSelectMode.set(template.bulkSelected.get().length > 0);
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.parent.typeId});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: template.data.parent._id,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: template.data.type.tab? template.data.type._id : null,
      pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
    });
  },
  'click .event_openRecordDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: template.data.type,
      dataId: template.data.record._id,
      mode:  'view',
      tab: template.data.type.tab? template.data.type._id: null
    });
  },
  'click .event_openRecordEditDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: template.data.type,
      dataId: template.data.record._id,
      mode:  'edit',
      tab: template.data.type.tab? template.data.type._id: null
    });
  }
});

Template.newKanbanlistItem.events({
  'submit .event_newRecord': async function(event, template){
    stopEvent(event, template, this);
    let button = template.$(".target_createRecord");
    let prevButtonContent = deactivatebutton(button);

    const type = template.data.type;
    const field = event.target[`input_${type._id}_edit_new`];
    const value = field.value;

    if(value && !_.isEmpty(value.trim())){
      try{
        const app = template.data.app;
        const parent = template.data.parent;
        const parentTypeId = type.prts && type.prts[type.prts.length-1] || null;
        const parentType = parentTypeId && Types.findOne({_id: parentTypeId}) || null;

        const ensureDataTypeCreationOnClient = [
          DataManager.getCollection(type._id),
          parentTypeId && DataManager.getCollection(parentTypeId)
        ];

        const selectMessage = Locale.translate('data_create_new_record_needs_parent', { parent_name: Locale.field(parentType, 'name', app), type_name: Locale.field(type, 'name', app)} )
        // use the provided parent or select one if the records need one or use null if there is no need for a parent
        reactivatebutton(button, prevButtonContent);
        const parentId = parent && parent._id || parentTypeId && await selectRecords({appId: app._id, typeId: parentType._id, message: '<i class="fas fa-info-circle fa-lg"></i> '+selectMessage}) || null;

        if(!parentTypeId || parentTypeId && parentId){
          button = template.$(".target_createRecord");
          prevButtonContent = deactivatebutton(button);
          //insert a brand new data in the database, then go there
          // await import('/imports/data/input/client/methodsData.js');

          const dataId = await Meteor.callWithLockAsync("insertNewData", parentId || null, type._id, {[template.data.autoTaskType._id]: value}); //parentId,typeid,field, newvalue = null
          reactivatebutton(button, prevButtonContent);

          // if(!template.data.noRedirect){
          //   goToEditRecord({
          //     app, type, dataId,
          //     mode: 'edit',
          //     tab: type.tab? type._id: null,
          //   });
          // }
          template.$(field).val("");
          // $('').focus();
        }else{
          toastr.warning(selectMessage, Locale.translate('canceled'));
        }
      }catch(error){
        processError(error, 573);
        reactivatebutton(button, prevButtonContent);
      }
    }
  },
});
