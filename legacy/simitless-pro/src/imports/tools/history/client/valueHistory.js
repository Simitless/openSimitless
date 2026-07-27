import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { CollectionManager } from '/imports/tools/collectionManager.js';
import { dbSchema } from '/imports/database/dbschema.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import Users from '/imports/tools/users.js';
import getUniqueColor from '/imports/tools/uniqueColor.js';
import '/imports/data/input/client/templates/displayValueLoader.js';
import './valueHistory.html';
import './valueHistory.css';

//console.log("LOAD valueHistory.js");

// TODO show history as diff for long values https://github.com/kpdecker/jsdiff
// 3 options :raw value, diff from current value, diff from previous value
// could be displayed in a split-window as well

Template.valueHistory.onCreated(function(){
  this.isValidToDisplay = new ReactiveVar(false);
  this.collectionId = new ReactiveVar();
  this.objectId = new ReactiveVar();
  this.fieldId = new ReactiveVar();
  this.collection = new ReactiveVar();
  this.historyCollection = new ReactiveVar();
  this.maxRecords = new ReactiveVar(10);

  Meteor.setTimeout(()=>{ // delay so that in case it's the first page loading the other subscription have a chance to get through
    this.autorun(()=>{
      const params = (Router.getQueryParam('history')  || '').split('.');
      if((params.length == 2 || params.length == 3) && params[1].length == 17 && CollectionManager.validateIsCollection(params[0])){
        this.collectionId.set(params[0]); // to trigger refresh when it changes, but only after this.collection is loaded
        this.objectId.set(params[1]);
        if(params.length > 2) this.fieldId.set(params[2]);
        this.isValidToDisplay.set(true);
      }
    });

    this.autorun(()=>{
      if(this.isValidToDisplay.get()){
        CollectionManager.getCollection(this.collectionId.get()).then((collection)=>{
          this.collection.set(collection);
        });
        CollectionManager.getHistoryCollection(this.collectionId.get()).then((historyCollection)=>{
          this.historyCollection.set(historyCollection);
        });
        Meteor.subscribeTemplate(this, 'history', this.collectionId.get(), this.objectId.get(), this.fieldId.get() || null, this.maxRecords.get());
      }
    });
  }, 100);
});

Template.valueHistory.helpers({
  getHistory: function(historyCollection, docId){
    if(historyCollection){
      return historyCollection.find({$or: [{objectId: docId}, {dataId: docId}]}, {sort: {until: -1, on: -1}});
    }
  },
  getObject: function(collection, docId){
    // This data comes from other subscriptions on the display that launched the history drawer.
    // The drawer does not subscribe to the object itself
    if(collection) return collection.findOne({_id: docId});
  },
  getEditableFields: function(collectionId, collection, app){
    if(collectionId && collection){
      if(collectionId.startsWith('data')){
        const type = Types.findOne({_id: collectionId.split(/[\._]/)[1]}, {fields: {sub: 1, constFilt: 1, reqFilt: 1, as: 1, linked: 1}});
        if(type && type.sub && type.sub.length > 0){
          return Types.find({_id: {$in: type.sub}}).fetch();
        }
      }else{
        const schema = dbSchema[collectionId.toUpperCase()];
        if(schema){
          const langs = _.intersection(Locale.availableLanguages, _.union([app.lang], app.langs));
          const allfields = _.compact(_.uniq(_.flatten(
            _.union(
              schema.Single,
              schema.Array
            ).map( field =>
              [
                field,
                ((field.indexOf('.')<0) && langs.map(lang => 'i18n.'+lang+'.'+field))
              ]
            )
          )));
          // console.log("allfields", allfields);
          return allfields;
        }
      }
    }
  },
  dottedFieldsHas: DottedFields.has,
  dottedFieldsGet: DottedFields.get, //Object, fieldCode
  fieldName: function(collectionId, editableField){
    const vals = editableField.split('.');
    const fieldName = Locale.translate(collectionId+'_edit_'+vals[vals.length - 1]);
    if(vals.length > 1 && !!~Locale.availableLanguages.indexOf(vals[1]))
      return fieldName+' <small>('+Locale.translate('language_'+vals[1])+')</small>';
    else return fieldName;
  },
  iconColor: function(userId){
    return {style: `color: ${getUniqueColor(userId, 'history')} !important;`};
  }
});

Template.valueHistory.events({
  'click .event_dismissHistoryDrawer': function(event, template){
    stopEvent(event, template, this);
    template.$('.slide-in').removeClass('slide-in');
    Meteor.setTimeout(()=>{
      Router.setQueryParam({history: null});
    }, 150);
  },
  'click .event_loadMore': function(event, template){
    stopEvent(event, template, this);
    template.maxRecords.inc(10);
    Meteor.setTimeout(()=>{
      template.find(".event_loadMore").scrollIntoView({behavior: "smooth"});
      template.find(".event_loadMore").scrollTo(0,  template.find(".event_loadMore").parent.scrollHeight);
    },2000)
  },
});

Template.valueHistory.onRendered(function(){
  this.$('.slide-panel').addClass('slide-in');
  // this.$('.slide-panel-overlay').addClass('slide-in');
});



Template.restorableDataValue.onCreated(function(){
  this.isValidValue = new ReactiveVar(false);
  this.autorun(async () => {
    const context = Template.currentData();
    this.isValidValue.set(
      FilterTools.validateRequired(context.data, context.fieldType)
        && FilterTools.validateConstraints(context.fieldType, context.value)
        && FilterTools.validateValueConstraints(context.data, context.fieldType, context.value)
        && await FilterTools.validateUniqueness(context.fieldType, context.data._id, context.value)
    );
  });
});

Template.restorableDataValue.events({
  'click .event_restoreDataHistory': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock('updateData',
      "MCUD17",
      template.data.data.typeId,
      template.data.data._id,
      template.data.fieldType._id,
      template.data.value,
      async (error) => {
        if(!processError(error,454)){
          const {default: toastr} = await import('/imports/tools/client/toastr.js');
          toastr.success(Locale.translate('history_changed'));
        }
      }
    );
  },
});


Template.restorableFieldValue.helpers({
  interpretValue: function(value, collectionId, editableField){
    // console.log('interpretValue', value, collectionId, editableField);
    switch(value){
      case true: return Locale.translate('history_value_true');
      case false: return Locale.translate('history_value_false');
      default:
        if (_.isNull(value) || _.isUndefined(value)) return '<i class="text-muted">'+Locale.translate('history_value_null')+'</i>';
        else if(_.isObject(value) || _.isArray(value)) return '<pre>'+JSON.stringify(value, null, 2)+'</pre>';
        else if(collectionId == 'type' && (editableField == 'displ' || editableField == 'direct') && value && value.length == 17){
          const type = Types.findOne({_id: value}, {fields: {i18n: 1, name: 1}}); const app = Applications.findOne({_id: type.appId}, {fields: {lang: 1, langs: 1}});
           return Locale.field(type, 'name', app);
        }else return s.prune(value, 250, '...');
    }
  },
  dottedFieldsGet: DottedFields.get, //Object, fieldCode
});

Template.restorableFieldValue.events({
  'click .event_restoreFieldHistory': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock('updateSetting',
      template.data.collectionId,
      template.data.object._id,
      template.data.editableField,
      template.data.value,
      async (error) => {
        if(!processError(error,455)){
          const {default: toastr} = await import('/imports/tools/client/toastr.js');
          toastr.success(Locale.translate('history_changed'));
        }
      }
    );
  },
});
