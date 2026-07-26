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
import './objectselect.html';

//console.log("LOAD objectselect.js");

// Load data from linked type
function onCreatedLoadData() {
  const template = this;
  this.autorun(() => {
    const context = Template.currentData();
    if(context.value && context.value.length > 0){
      if(context.type.opts && context.type.opts.showfullLink){
        // this.subscription = this.subscribe("data.fullDisplay", context.type.link, context.value); // subscribe to the posts publication
        template.subscription = Data.mutualizedFullDisplayValueSubscription.subscribe(template, context.type.link, context.value);

      }else{
        // this.subscription = this.subscribe('data.display', context.type.link, context.value); // subscribe to the posts publication
        template.subscription = Data.mutualizedDisplayValueSubscription.subscribe(template, context.type.link, context.value);
      }
    }
  });
}

Template.data_objectselect.onCreated(onCreatedLoadData);
Template.edit_objectselect.onCreated(onCreatedLoadData);


Template.search_objectselect.onCreated(function() {
  const template = this;
  this.autorun(() => {
    const context = Template.currentData();
    if(context.filterVal && context.filterVal.length > 0){
      if(context.type.opts && context.type.opts.showfullLink){
        // this.subscription = this.subscribe("data.fullDisplay", context.type.link, context.filterVal); // subscribe to the posts publication
        template.subscription = Data.mutualizedFullDisplayValueSubscription.subscribe(template, context.type.link, context.filterVal);
      }else{
        // this.subscription = this.subscribe('data.display', context.type.link, context.filterVal); // subscribe to the posts publication
        template.subscription = Data.mutualizedDisplayValueSubscription.subscribe(template, context.type.link, context.filterVal);
      }
    }
  });
});

// process events
Template.data_objectselect.events({
  "click .event_newRecord": async function(event, template){
    stopEvent(event, template, this);
    template.$(event.target).prop('disabled', true);

    // await import('/imports/data/input/client/methodsData.js');

    const ensureDataTypeCreationOnClient = DataManager.getCollection(template.data.type.link); // https://github.com/meteor/meteor/issues/3025
    Meteor.callWithLock("insertNewData", null, template.data.type.link, async function(error, result){
      if(!processError(error,176) && result){
        await template.data.kickback.update(result || null);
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
  "click .event_emptyValues": async function(event, template){
    stopEvent(event, template, this);
    await template.data.kickback.update(null);
  },
  "click .event_selectValues": async function(event, template){
    stopEvent(event, template, this);
    const { selectRecords } = await import('/imports/tools/client/selectRecords.js');
    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(()=>{ reactiveContext.set(Template.currentData())});
    await template.data.kickback.update(await selectRecords(()=>{
      const context = reactiveContext.get();
      return {
        appId: context.app._id,
        typeId: context.type.link,
        message: Locale.translate('data_select_from_list'),
        selected: context.value || null
      };
    }, {stepped:true}) || null);
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.type.link})
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: template.data.value,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: null,
    });
  }
});


Template.search_objectselect.events({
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
        selected: context.type.defVal || null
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

Template.edit_objectselect.events({
  "click .event_emptyValues": function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(464));
  },
  "click .event_selectValues": async function(event, template){
    stopEvent(event, template, this);

    if(template.data.type.link) { //check that the object does exists
      const { selectRecords } = await import('/imports/tools/client/selectRecords.js');
      const reactiveContext = new ReactiveVar(template.data);
      template.autorun(()=>{ reactiveContext.set(Template.currentData())});
      const value = await selectRecords(()=>{
        const context = reactiveContext.get();
        return {
          appId: context.app._id,
          typeId: context.type.link,
          message: Locale.translate('data_select_from_list'),
          selected: context.type.defVal || null
        };
      });

      if (!_.isEqual(context.type.defVal, value)) {
        Meteor.callWithLock("updateSetting", "type", context.type._id, "defVal", value, processErrorLoc(180));
      }

    }
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.type.link});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: template.data.type.defVal,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: null,
    });
  }
});


Template.settings_objectselect.events({
  'change .event_setShowfullLink': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.showfullLink", !(template.data.type.opts && template.data.type.opts.showfullLink), processErrorLoc(590));
  },
});
