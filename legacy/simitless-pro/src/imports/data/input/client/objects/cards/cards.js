import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/data/input/client/actions/bulkSelectControls.js';
import '/imports/data/input/client/templates/columnLabel.js';
import '/imports/data/input/client/templates/inlineFieldLoader.js';
import '../table/table.js';
import './cards.html';
import './cards.css';
import '/imports/style/tiled-wall.css';
import '/imports/style/delay.css';

//console.log("LOAD cards.js");

Template.cards.onCreated(function() {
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
    //   instance.dataCount.set(context.dataContent && ((context.dataContent.hasOwnProperty("length") && context.dataContent.length) || (context.dataContent.count && context.dataContent.count())) || null);
    // });

    instance.autorun(()=>{ // make the bulk select mode tied to the list of selection
      instance.bulkSelectMode.set(instance.bulkSelected.get().length > 0);
    });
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

Template.cards.helpers({
});

Template.cards.events({
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+((template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && template.data.type.prts[0]) || template.data.type._id)});
  },

});


Template.cardTile.events({
  'click .event_addToBulkSelect': function(event, template){
    stopEvent(event, template, this);
    console.log("addToBulkSelect", template);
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

Template.settings_cards.events({
  'change .event_toggleOption': function(event, template){
    stopEvent(event, template, this);
    if(template.data && template.data.type && template.data.type.opts && template.data.type.opts.columns && !!~template.data.type.opts.columns.indexOf(event.target.value)){
      Meteor.callWithLock("removeSetting", "type", template.data.type._id, "opts.columns", event.target.value, processErrorLoc(200));
    }else{
      Meteor.callWithLock("addSetting", "type", template.data.type._id, "opts.columns", event.target.value, processErrorLoc(201));
    }
  },
});
