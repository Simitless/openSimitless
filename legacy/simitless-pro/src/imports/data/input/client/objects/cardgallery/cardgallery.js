import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Random } from 'meteor/random';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import '/imports/data/input/client/actions/bulkSelectControls.js';
import '/imports/components/client/filePreview.js';
import '/imports/data/input/client/templates/columnLabel.js';
import '/imports/data/input/client/templates/inlineFieldLoader.js';
import '/imports/tools/uploadZone/client/uploadZone.js';
import '../table/table.js';
import '../gallery/gallery.js';
import './cardgallery.html';
import './cardgallery.css';
import '/imports/style/delay.css';

//console.log("LOAD cardgallery.js");

Template.cardgallery.onCreated(function(){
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

  //subscribe data to show the first few gallery photos

  if(this.data.inline){
    this.publicationId = "imgpub"+Random.id();
    instance.autorun(()=>{
      const context = Template.currentData();
      if(context.inline){
        this.subscription = this.subscribe(
          "type.data.list",
          this.publicationId, // publicationId
          context.type._id, //typeId
          (context.parent && context.parent._id) ? context.parent._id : null, // parentId
          null, //text
          null, //ids
          null, //skip
          10, //limit
          null, //sort
          null, // filters
          Locale.getLanguage() //lang
        );
      }
    });
  }

});

Template.cardgallery.helpers({
  getInlineData: function(){
    const instance = Template.instance();
    if(instance.publicationId){
      return DataManager.getCollection(instance.data.type._id).find({[instance.publicationId]: true}).fetch();
    }
  },
  pluckWithDispl: function(inlineData, autoImageTypeId){
    return inlineData.map((item)=>{
      return _.extend({}, item[autoImageTypeId], {displ: item.displ});
    });
  }
});

Template.cardgallery.events({
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+((template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && template.data.type.prts[0]) || template.data.type._id)});
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.parent.typeId})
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



Template.cardgalleryTile.helpers({
  overrideImageToText: function(type){
    return _.extend({}, type, {as: "text"});
  },
});


Template.cardgalleryTile.events({
  'click .event_addToBulkSelect': function(event, template){
    stopEvent(event, template, this);
    console.log("addToBulkSelect", template);
    template.data.bulkSelected.toggleInArray(template.data.record._id);
    // template.bulkSelectMode.set(template.bulkSelected.get().length > 0);
  },
  'click .event_openRecordDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: template.data.type,
      dataId: template.data.record._id,
      mode: 'view',
      tab: template.data.type.tab? template.data.type._id: null
    });
  },
  'click .event_openRecordEditDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: template.data.type,
      dataId: template.data.record._id,
      mode: 'edit',
      tab: template.data.type.tab? template.data.type._id: null
    });
  },
  'click .event_openPreviews': async function(event, template){
    stopEvent(event, template, this);
    // console.log("OPEN PREVIEWS");

    // set current file or create reactive var for it
    template.currentFile = (template.currentFile && template.currentFile.set(template.data.record[template.data.autoImageType._id])) || new ReactiveVar(template.data.record[template.data.autoImageType._id]);

    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.popupPreview, {data: ()=>{
      return {
        inline: false,
        siblingNav: template.data.dataContent.map((record)=>{
          return _.extend({}, record[template.data.autoImageType._id], {displ: record.displ});
        }),
        file: template.currentFile.get(),
        changeFile: (newFile)=>{
          template.currentFile.set(newFile);
        }
      }
    }, onTop: true, transparentBg: true, width: 'large', backdrop: undefined, customClass: 'previewImageBox'});
  },
});


Template.settings_cardgallery.events({
  'change .event_toggleOption': function(event, template){
    stopEvent(event, template, this);
    if(template.data && template.data.type && template.data.type.opts && template.data.type.opts.columns && !!~template.data.type.opts.columns.indexOf(event.target.value)){
      Meteor.callWithLock("removeSetting", "type", template.data.type._id, "opts.columns", event.target.value, processErrorLoc(200));
    }else{
      Meteor.callWithLock("addSetting", "type", template.data.type._id, "opts.columns", event.target.value, processErrorLoc(201));
    }
  },
});


Template.create_bulk_cardgallery.onCreated(function(){
  this.toImageType = new ReactiveVar();
});


Template.create_bulk_cardgallery.onRendered(function(){
  SimLog.findIn(this.data.type.sub);
  const imageType = Types.findOne({ _id: { $in: this.data.type.sub }, as: 'image' }, {fields: {_id: 1}});
  this.toImageType.set(imageType && imageType._id);
});


Template.create_bulk_cardgallery.helpers({
  getImageTypes: function(type){
    return Types.getOfAsType(type.sub,'image').fetch();
  },
  uploadArguments: function(app, type, parent, toImageType, template){
    return{
      slingshotDirective: "data_image",
      authorizationContext: {wsId: app.orgId, appId: app._id, typeId: type._id},
      thumbnail: { quality: 0.5, size: "300x300"}, // only apply to images, ignored otherwise
      multi: true,
      // compressImage: { quality: 0.5 },
      // size: (!!inline)?"inline":"small",
      icon: 'far fa-file-image',
      afterUpload: async (newValue)=>{
        // await import('/imports/data/input/client/methodsData.js');
        const ensureDataTypeCreationOnClient = DataManager.getCollection(type._id); // https://github.com/meteor/meteor/issues/3025
        Meteor.callWithLock("insertNewData", parent && parent._id, type._id, {[toImageType]: newValue}, async function (error, result) {
          if(!processError(error, 453) && result){
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(newValue.name, 'file added');
            // instance.tempValue.set(newValue);
            // const validated = FilterTools.validateConstraints(type, newValue) && FilterTools.validateValueConstraints(parent, type, newValue); // validate if there's constraints
            // instance.validated.set(validated);
            // SimLog.debug("CHECK UPDATE DATA", parent._id, type._id, newValue, (parent[type._id] !== newValue)? "different value": "same value", validated? "valid": "conflict");
            // SimLog.debug("CHECK different", parent[type._id], newValue, (parent[type._id] !== newValue));
            // SimLog.debug("CHECK valid", validated, FilterTools.validateConstraints(type, newValue), FilterTools.validateValueConstraints(parent, type, newValue));
            // if(validated){ // check and update if validated
              // if (parent._id) { //check that the object does exists
              //   if(parent[type._id] !== newValue) {
              //     const ensureDataTypeCreationOnClient = DataManager.getCollection(parent.typeId); // https://github.com/meteor/meteor/issues/3025
              //     Meteor.callWithLock("updateData", "MCUD6", parent.typeId, parent._id, type._id, newValue, processErrorLoc(174));
              //   }
              // }
            // }
          }
        });
      },
      afterAllDone(){
        template.data.close();
      }
    };
  }
});

Template.create_bulk_cardgallery.events({
  'change .event_selectImageDestination': function(event, template){
    stopEvent(event, template, this);
    template.toImageType.set(event.target.value);
  },
});
