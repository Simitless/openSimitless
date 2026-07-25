import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { Session } from 'meteor/session';
import './createDataButton.html';
import { AppViewsEvents } from '/imports/app/client/views/appViewsEvents.js';

//console.log("LOAD createDataButton.js");

Template.createDataButton.onRendered(function () {
  const template = this;
  // check for record creation based on special link
  const createOrder = Router.getQueryParam('createRecord');
  if(createOrder && template.data.type.linkcreate && template.data.type.linkcreate == createOrder){
    Router.setQueryParam({createRecord: null});
    AppViewsEvents['click .event_createData'].call(template.data, {} /*event*/, template);
    Session.set("queryParamRecordCreated", template.data.type._id);
  }
  // AppViewsEvents['click .event_createData']({} /*event*/, template);
});

Template.createDataButton.helpers({
  getTextKey: (parent, model)=>{
    if(parent && model){
      return 'data_duplicate_record_within_parent';
    }else if(parent && !model){
      return 'data_create_new_record_within_parent';
    }else if(!parent && model){
      return 'data_duplicate_record';
    }else{ // !parent && !model
      return 'data_create_new_record';
    }
  }
});

//import '/imports/data/input/client/templates/createDataButton.js';
Template.createDataButton.events(AppViewsEvents); //_.extend({}, AppViewsEvents, {moreHere: });
