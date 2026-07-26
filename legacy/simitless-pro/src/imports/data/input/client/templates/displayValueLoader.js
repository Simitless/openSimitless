import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Types } from '/imports/database/collections/types.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import './displayValueLoader.html';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';

//console.log("LOAD displayValueLoader.js");

Template.displayValueLoader.onCreated(function(){
  const template = this;
  console.log("DISPLAY VALUE LOADER");
  // template.sourceId = 'src_'+Random.id();
  template.autorun(() => {
    const context = Template.currentData();
    // console.log("displayValueLoader", context);
    if(context.typeId && (context.dataIds || context.dataId)){
      template.subscription = Data.mutualizedDisplayValueSubscription.subscribe(template, context.typeId, context.dataIds || context.dataId);
      // Meteor.subscribeTemplate(template, 'data.display', context.typeId, context.dataIds || context.dataId); // subscribe to the posts publication
    }
  });
});

// Template.displayValueLoader.onDestroyed(function(){
//   Data.mutualizedDisplayValueSubscription.unsubscribe(this.sourceId);
// });


Template.displayValueLoader.events({
  'click .event_openLinkerDetailsPopup': function(event, template){
    // if(Router.getQueryParam('type')){
      stopEvent(event, template, this);
      const type = this.type;
      const dataId = this.dataId;

      // if parent is open in main frame, dismiss popup otherwise, go there
      const keepPopup = Router.getRouteName() != 'data.dataId' || Router.getParam('dataId') != dataId || Router.getParam('typeId') != type._id;

      goToEditRecord({
        app: this.app,
        type: keepPopup && type || null,
        dataId: keepPopup && dataId || null,
        mode: keepPopup && (Router.getQueryParam('mode') || (type && type.popMode) || 'view') || null,
        tab: type.tab? type._id: null
      });
    // }
  },
});


Template.displayValueCallbacksActions.events({
  "click .event_actionCallback": function(event, template){
    stopEvent(event, template, this);
    const key = this.key;
    if(key && template.data.callbacks && template.data.callbacks[key] && _.isFunction(template.data.callbacks[key])){
      template.data.callbacks[key](template.data.value);
    }
  },
});
