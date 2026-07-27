import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './templatePublish.html';


Template.templatePublish.events({
  "click .event_publishTemplate": function(event, template){
    stopEvent(event, template, this);
    const objectId =  template.data.object._id;
    const objectType = template.data.objectType;
    if(!template.data.object.model){
      Meteor.callWithLock("setModel", objectType, objectId, true, processErrorLoc(58));
    }else {
      new Confirmation({
        message: Locale.translate('template_unpublish_confirm', {name: Locale.field(template.data.object, 'name', template.data.app)}),
        title: Locale.translate('template_unpublish_confirm_title'),
        cancelText: Locale.translate('button_cancel'),
        okText: Locale.translate('template_unpublish_button'),
        success: false // whether the button should be green or red
      }, function (result) {
        if (result) {
          Meteor.callWithLock("setModel", objectType, objectId, false, processErrorLoc(59));
        }
      });
    }
  }
});
