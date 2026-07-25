import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import SearchSource from '/imports/tools/searchsource/client/';
import { buildSearchRegexp, highlightSearch } from '/imports/tools/client/highlightSearch.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/security/client/noaccess.js';
import '/imports/security/client/checklogged.js';
import '../typeSelector/selectType.js';
import './newType.html';
import './newType.css';

//console.log("LOAD newType.js");


const TypeModelSearch = new SearchSource('typeModels', ['name', 'desc'], {
  keepHistory: 1000 * 60 * 5,
  // localSearch: true
});

Template.newType.onCreated(function(){
  this.numResults = 5;
  this.skip = new ReactiveVar(0);
  this.searchString = new ReactiveVar("");
  this.manualTypeSelection = new ReactiveVar(null);
  this.autorun(() => {
    if(!this.manualTypeSelection.get() && !_.isEmpty(this.searchString.get())){
      TypeModelSearch.search(this.searchString.get(), {
        skip: this.skip.get()*this.numResults,
        limit: this.numResults,
        mainOnly: !(this.data.parent && this.data.parent._id)
      });
    }
  });
  this.autorun(()=>{
    processError(TypeModelSearch.getStatus().error,27);
  });
});

Template.newType.helpers({
  getTypeModels: function() {
    const searchString = Template.instance().searchString.get();
    const regexp = buildSearchRegexp(searchString);

    return TypeModelSearch.getData({
      docTransform: function(doc){
        return _.extend({}, doc, {
          i18n: _.object(_.keys(doc.i18n).map((lang)=>{
            return [
              lang, {
                name: highlightSearch(doc.i18n[lang].name, regexp),
                desc: highlightSearch(doc.i18n[lang].desc, regexp)
              }
            ]
          })),
        });
      },
      sort: {score: -1, modelUse: -1},
    });
  },
  searchStatus: function() {
    return TypeModelSearch.getStatus();
  },
  hasNextResults(metadata){
    const instance = Template.instance();
    return (instance.skip.get()*instance.numResults)+instance.numResults <= metadata.count;
  },
  hasPreviousResults(){
    return Template.instance().skip.get() > 0;
  },
  searchMetadata(){
    return TypeModelSearch.getMetadata();
  }
});

function searchTypeModel(event, template){
  template.searchString.set(event.target.value.trim());
}

Template.newType.events({
  "click .event_previousResults": function(event, template){
    stopEvent(event, template, this);
    template.skip.dec(1);
  },
  "click .event_nextResults": function(event, template){
    stopEvent(event, template, this);
    template.skip.inc(1);
  },
  "blur/change .event_searchTypeModel": searchTypeModel,
  "input .event_searchTypeModel": _.debounce(searchTypeModel, 500),
  "click .event_manualOff": function(event, template){
    stopEvent(event, template, this);
    template.manualTypeSelection.set();
  },
  "click .event_manualObject": function(event, template){
    stopEvent(event, template, this);
    template.manualTypeSelection.set('object');
  },
  "click .event_manualField": function(event, template){
    stopEvent(event, template, this);
    template.manualTypeSelection.set('field');
  },
  "click .event_manualLink": function(event, template){
    stopEvent(event, template, this);
    template.manualTypeSelection.set('link');
  },
  "click .event_addTypeModel": function(event, template){
    stopEvent(event, template, this);
    var value = template.searchString.get();

    if(!s.isBlank(value)){
      // Meteor.call("addOwnDataTypeToApp", template.data.app._id, value, processErrorLoc(28));

      var appData = Applications.findOne({_id: template.data.app._id});

      if(appData){
        //create the datatypes corresponding to the datamodel
        Meteor.callWithLock("createType", null, null, "table", {
          name: value,
          orgId: appData.orgId,
          appId: appData._id,
        }, async (error, result) =>{
          if(result && !processError(error,29)){
            Router.setQueryParam({edit: "type."+result});
            template.searchString.set("");
            const { bootbox } = await import('/imports/tools/client/bootbox.js');
            bootbox.hideAll();
          }
        });
      }
    }
  },
});

Template.newType.onRendered(function(){
  Meteor.setTimeout(() => {
    SimLog.timeout(7);
    this.$(".event_searchTypeModel").focus();
  },500)
});

Template.newTypeAdd.onCreated(function(){
  this.extend = new ReactiveVar(false);
});


Template.newTypeAdd.events({
  'click .event_selectRecommendedDataModel': async function(event, template){
    stopEvent(event, template, this);
    //create the datatypes corresponding to the datamodel
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.hideAll();
    Meteor.callWithLock("recursiveInsertTypes", {
      wsId: template.data.app.orgId,
      appId: template.data.app._id,
      dataModelId: template.data.model._id,
      parentId: template.data.parent && template.data.parent._id,
      followingId: template.data.next && template.data.next._id,
      typeInsertOnly: true, // this is not a full app, some things are going to be different (description, order of fields)
      alternativeName: template.data.searchString,
    }, async (error, result) => {
      processError(error,31);
      if(result && !error){
        if(result.typeNames.length > 0){
          const {default: toastr} = await import('/imports/tools/client/toastr.js');
          toastr.success("<ul>" + result.typeNames.map((name)=>{ return "<li>" + name + "</li>"}).join("") + "</ul>" , Locale.translate("type_new_added_confirm", {smart_count: result.typeNames.length}));
        }
      }
    });
  },
  'click .event_extendDefinition'(event, template) {
    stopEvent(event, template, this);
    template.extend.toggle();
  }
});


Template.displaynewTypePreviewLoader.onCreated(function(){
  this.autorun(()=>{
    if(Template.currentData().subTypeIds){
      Meteor.subscribeTemplate(this, "type.preview", Template.currentData().subTypeIds);
    }
  });
});
