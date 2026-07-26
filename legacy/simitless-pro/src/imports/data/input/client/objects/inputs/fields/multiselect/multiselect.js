import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Types } from '/imports/database/collections/types.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/data/input/client/templates/displayValueLoader.js';
import './multiselect.html';

//console.log("LOAD multiselect.js");

// Load data from linked type
function onCreatedLoadData() {
  const template = this;
  template.autorun(() => {
    const context = Template.currentData();
    if(context.value && context.value.length > 0){
      if(context.type.opts && context.type.opts.showfullLink){
        // template.subscription = template.subscribe('data.fullDisplay', context.type.link, context.value); // subscribe to the posts publication
        template.subscription = Data.mutualizedFullDisplayValueSubscription.subscribe(template, context.type.link, context.value);
      }else{
        // template.subscription = template.subscribe('data.display', context.type.link, context.value); // subscribe to the posts publication
        template.subscription = Data.mutualizedDisplayValueSubscription.subscribe(template, context.type.link, context.value);
      }
    }
  });
};

Template.data_multiselect.onCreated(onCreatedLoadData);
Template.edit_multiselect.onCreated(onCreatedLoadData);


Template.search_multiselect.onCreated(function() {
  const template = this;
  template.autorun(() => {
    const context = Template.currentData();
    if(context.filterVal && context.filterVal.length > 0){
      if(context.type.opts && context.type.opts.showfullLink){
        // template.subscription = template.subscribe('data.fullDisplay', context.type.link, context.filterVal); // subscribe to the posts publication
        template.subscription = Data.mutualizedFullDisplayValueSubscription.subscribe(template, context.type.link, context.filterVal);
      }else{
        // template.subscription = template.subscribe('data.display', context.type.link, context.filterVal); // subscribe to the posts publication
        template.subscription = Data.mutualizedDisplayValueSubscription.subscribe(template, context.type.link, context.filterVal);
      }
    }
  });
});


Template.data_multiselect.helpers({ensureArray: _.ensureArray});
Template.edit_multiselect.helpers({ensureArray: _.ensureArray});

// process events
Template.data_multiselect.events({
  'click .event_newRecord': async function(event, template){
    stopEvent(event, template, this);
    template.$(event.target).prop('disabled', true);
    // const linkableObject = template.data.parent;
    // const linkableId = template.data.type._id;

    // await import('/imports/data/input/client/methodsData.js');

    const ensureDataTypeCreationOnClient = DataManager.getCollection(template.data.type.link); // https://github.com/meteor/meteor/issues/3025
    Meteor.callWithLock("insertNewData", null, template.data.type.link, async (error, result)=>{
      if(!processError(error,176) && result){
        await template.data.kickback.add(result, true);
        const type = Types.findOne({_id: template.data.type.link});
        goToEditRecord({
          app: template.data.app,
          type,
          dataId: result,
          mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
          tab: null,
        });
      }
    });
  },
  'click .event_emptyValues': async function(event, template){
    stopEvent(event, template, this);
    await template.data.kickback.set([]);
  },
  'click .event_removeValue': async function(event, template){
    stopEvent(event, template, this);
    await template.data.kickback.remove(this.item);
  },
  'click .event_selectValues': async function(event, template){
    stopEvent(event, template, this);
    const { selectRecords } = await import('/imports/tools/client/selectRecords.js');
    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(()=>{ reactiveContext.set(Template.currentData())});

    await template.data.kickback.set(await selectRecords(()=>{
      const context = reactiveContext.get();
      return {
        appId: context.app._id,
        typeId: context.type.link,
        message: Locale.translate('data_select_multi_from_list'),
        selected: context.value || []
      };
    }, {multi: true}) || []);
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.type.link});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: this.item,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: null,
    });
  }
});


Template.search_multiselect.events({
  'click .event_selectValues': async function(event, template) {
    stopEvent(event, template, this);

    const { selectRecords } = await import('/imports/tools/client/selectRecords.js');
    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(()=>{ reactiveContext.set(Template.currentData())});
    const value = await selectRecords(()=>{
      const context = reactiveContext.get();
      return {
        appId: context.app._id,
        typeId: context.filterType.link,
        message: Locale.translate('data_select_from_list'),
        selected: context.type.defVal || []
      };
    });


    const filters = template.data.search.filter;

    let change = false;
    for(let i = 0; i < filters.length; i++){
      if(filters[i].id == template.data.filterStep && filters[i].val != value){
        filters[i].val = value;
        change = true;
      }
    }
    if(change){
      template.data.search.update("filter", filters);
      Meteor.setTimeout(()=>{
        popup.close();
      }, 500);
    }
  },
});

Template.edit_multiselect.events({
  'click .event_emptyValues': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", [], processErrorLoc(464));
  },
  "click .event_selectValues": async function(event, template){
    stopEvent(event, template, this);

    if(template.data.type.link) { //check that the object does exists
      const { selectRecords } = await import('/imports/tools/client/selectRecords.js');
      const reactiveContext = new ReactiveVar(template.data);
      template.autorun(()=>{ reactiveContext.set(Template.currentData())});
      const values = await selectRecords(()=>{
        const context = reactiveContext.get();
        return {
          appId: context.app._id,
          typeId: context.type.link,
          message: Locale.translate('data_select_multi_from_list'),
          selected: context.type.defVal || []
        };
      }, {multi: true});

      if (!_.isEqual(context.type.defVal, values)) {
        Meteor.callWithLock("updateSetting", "type", context.type._id, "defVal", values, processErrorLoc(180));
      }
    }
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type =  Types.findOne({_id: template.data.type.link});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: this.item,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: null,
    });
  }
});


Template.settings_multiselect.events({
  'change .event_setShowfullLink': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.showfullLink", !(template.data.type.opts && template.data.type.opts.showfullLink), processErrorLoc(590));
  },
});
