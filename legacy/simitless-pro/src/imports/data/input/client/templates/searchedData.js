import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { Random } from 'meteor/random';
import '/imports/data/input/client/templates/inlineFieldLoader.js';
import { Types } from '/imports/database/collections/types.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/tools/client/templateImport/';
import './dataPaginate.js';
import './dataSort.js';
import './dataGroup.js';
import './dataFilter.js';
import './searchedData.html';
import './searchedData.css';

// import { deepDiffMapper } from '/imports/tools/deepDiffMapper.js';

//console.log("LOAD searchedData.js");

Template.searchedData.onCreated(function() {
  const instance = this;
  instance.countId = Random.id();
  instance.publicationId = "sdpub"+Random.id();


  // const equalFilters = (a,b, ...args)=>{
  //   console.log("equalFilters", a, b, deepDiffMapper(a, b), _.isEqual(a,b));
  //   return _.isEqual(a,b);
  // }

  // NOTE: _.isEqual performs a deep comparision of objects. It's more expensive, but here it avoids re-runs of full subscriptions and re-render
  instance.typeId = new ReactiveVar(instance.data.type._id);
  instance.parentId = new ReactiveVar(instance.data.parent && instance.data.parent._id || null);
  instance.hasSearch = new ReactiveVar(!!instance.data.search);
  instance.searchText = new ReactiveVar(instance.data.search && instance.data.search.text);
  instance.searchIds = new ReactiveVar(instance.data.search && instance.data.search.ids, _.isEqual);
  instance.searchSkip = new ReactiveVar(instance.data.search && instance.data.search.skip);
  instance.searchLimit = new ReactiveVar(instance.data.search && instance.data.search.limit);
  instance.searchSort = new ReactiveVar(instance.data.search && instance.data.search.sort, _.isEqual);
  instance.searchFilter = new ReactiveVar(instance.data.search && instance.data.search.filter); // _.isEqual prevents refresh when the objects are equal (objects are always different otherwise...) but it somehow prevents a calendar from reframing itself correctly

  // context filder to pick only the reactive data we need to not trigger publication re-runs
  instance.autorun(()=>{
    const context = Template.currentData();
    // console.log("update context search info", context);
    instance.typeId.set(context.type && context.type._id);
    instance.parentId.set(context.parent && context.parent._id || null);
    instance.hasSearch.set(!!context.search);
    instance.searchText.set(context.search && context.search.text);
    instance.searchIds.set(context.search && context.search.ids);
    instance.searchSkip.set(context.search && context.search.skip);
    instance.searchLimit.set(context.search && context.search.limit);
    instance.searchSort.set(context.search && context.search.sort);
    instance.searchFilter.set(context.search && context.search.filter);
  });

  // //////////////////////////// START DEBUG BLOCK //////////////////////////////
  // const context = {
  //   typeId: instance.typeId.get(),
  //   parentId: instance.parentId.get(),
  //   searchText: instance.searchText.get(),
  //   searchIds: instance.searchIds.get(),
  //   searchSkip: instance.searchSkip.get(),
  //   searchLimit: instance.searchLimit.get(),
  //   searchSort: instance.searchSort.get(),
  //   searchFilter: instance.searchFilter.get(),
  //   hasSearch: instance.hasSearch.get(),
  //   language
  // };
  // console.log("DEBUG - WHAT HAS CHANGED ? ", deepDiffMapper(global.diffcontext, context));
  // global.diffcontext = context;
  // console.log("DEBUG - searchedData CURRENT DATA", context, Deps.active);
  // //////////////////////////// END DEBUG BLOCK //////////////////////////////

  instance.autorun(()=>{
    if(instance.typeId.get() && instance.hasSearch.get()){
      instance.subscribe("type.data.filter.count",
        instance.countId,
        instance.typeId.get(),
        instance.parentId.get(),
        instance.searchText.get(),
        instance.searchIds.get(),
        instance.searchFilter.get(),
        Locale.getLanguage()
      );
    }
  });

  instance.autorun(()=>{
    // const count = Counter.get(instance.countId);
    // console.log("RUN SUBSCRIPTION", instance, count);
    // count && count > 0
    if(instance.typeId.get() && instance.hasSearch.get()){
      Meteor.subscribeTemplate(instance, "type.data.list",
        instance.publicationId,
        instance.typeId.get(),
        instance.parentId.get(),
        instance.searchText.get(),
        instance.searchIds.get(),
        instance.searchSkip.get(),
        instance.searchLimit.get(),
        instance.searchSort.get(),
        instance.searchFilter.get(),
        Locale.getLanguage()
      ); // subscribe to the posts publication
    }
  });

  instance.autorun(()=>{
    const count = Counter.get(instance.countId);
    // console.log("COUNTER AUTO RESET", count, instance);
    if(count && count > 0 && instance.hasSearch.get()){
      // if there is less rows than current skip, set skip to 0 so that there is a page to show
      const searchSkip = instance.searchSkip.get();
      // console.log("SET SKIP 0", {searchSkip, count});
      if(searchSkip && count < searchSkip){
        instance.data.search.update("skip", 0);
      }else{ // already 0, cannot nullify more than that !
        // if there is less rows than current limit, ensure skip is 0 as well as there will be no page
        // but don't trigger any change if 0 is already there or similar (null, undefined)
        const searchLimit = instance.searchLimit.get()
        // console.log("SET LIMIT 0", {searchLimit, count, searchSkip}, searchLimit && count <= searchLimit && searchSkip > 0);
        if(searchLimit && count <= searchLimit && searchSkip > 0){
          instance.data.search.update("skip", 0);
        }
      }
    }
  });
});


Template.searchedData.helpers({
  genDefaultColumns: function(type, parent, listItAll){
    return FilterTools.genDefaultColumns(type, !!parent  && !listItAll);
  },
  getValuesOfGroups: function(type, search, publicationId){
    const settings = {fields: _.object(search.group.map(g => [g,1]))};
    if(search.sort) settings.sort = _.object(search.sort);
    if(search.limit) settings.limit = search.limit;

    const values = {};
    for (let i = 0; i < search.group.length; i++) {
      values[search.group[i]] = [];
    }
    DataManager.getCollection(type._id).find({ typeId: type._id, [publicationId]: true}, settings).forEach((d)=>{
        for (let i = 0; i < search.group.length; i++) {
          if(!~values[search.group[i]].indexOf(d[search.group[i]])){
            values[search.group[i]].push(d[search.group[i]]);
          }
        }
    });
    const keys = _.keys(values)
    return _.combine(_.values(values)).map(c=>{ return _.object(keys, c)});
  },
  loadDataContent: function(type, search, publicationId, currentGroupValue){
    const settings = {};
    if(search.sort) settings.sort = _.object(search.sort);
    if(search.limit) settings.limit = search.limit;

    // use the publication ID made for this search
    // to find from document from current publication "type.data.list" only
    // as there is no text-index to repeat the search on the client side
    if(currentGroupValue){
      return DataManager.getCollection(type._id).find(_.extend({[publicationId]: true}, currentGroupValue), settings).fetch();
    }else{
      return DataManager.getCollection(type._id).find({[publicationId]: true}, settings).fetch();
    }
  },
  isDefaultSort: function(sort){
    return (sort && sort.length == 1 && (sort[0][0] == "mod" || sort[0][0] == "score") && (sort[0][1] == -1 || sort[0][1] == 'desc'));
  },
  checkHasAndIsNotAllReadonly: function(filters){
    if(filters && filters.length > 0){
      for(let i = 0; i< filters.length; i++){
        if(!filters[i].ro){
          return true;
        }
      }
    }
    return false;
  }
});

Template.searchedData.events({
  'click .event_removeFilterInSelected': function(event, template){
    stopEvent(event, template, this);
    template.data.search.update("ids", null);
  },
  'click .event_clearSearchText': function(event, template){
    stopEvent(event, template, this);
    template.data.search.update("text", '');
  },
  'focus/blur/change/input .event_textSearch': throttleInput(function textSearch(event, template){
    stopEvent(event, template, this);
    template.data.search.update("text", event.target.value);
  }),
});
