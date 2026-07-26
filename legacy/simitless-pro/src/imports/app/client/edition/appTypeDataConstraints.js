import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Types } from '/imports/database/collections/types.js';
import { Random } from 'meteor/random';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/data/input/client/templates/dataFilter.js';
import './appTypeDataConstraints.html';

//console.log("LOAD appTypeDataConstaints.js");

Template.appTypeDataConstraints.helpers({
  updateConstraint: function(type){
    return {
      filter: type.constFilt,
      update: function(field, values){
        Meteor.callWithLock("updateSetting", "type", type._id, "constFilt", values, processErrorLoc(60));
      }
    };
  },
  updateRequired: function(type){
    return {
      filter: type.reqFilt,
      update: function(field, values){
        Meteor.callWithLock("updateSetting", "type", type._id, "reqFilt", values, processErrorLoc(61));
      }
    };
  },
});

Template.appTypeDataConstraints.events({
  'click .event_addValueFilter': function(event, template){
    stopEvent(event, template, this);
    const newValFilt = _.clone(template.data.type.valFilt) || [];
    newValFilt.push({_id: "constr"+Random.id(), constFilt: [], reqFilt: []});
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "valFilt", newValFilt, processErrorLoc(62));
  }
});


Template.appTypeDataConstraintsValueRow.helpers({
  updateConstraint: function(type, filterSet){
    return {
      filter: filterSet.constFilt,
      update: function(field, values){
        const valFilt = type.valFilt;
        for (let i=0; i< valFilt.length; i++) {
          if(valFilt[i]._id == filterSet._id){
            valFilt[i].constFilt = values;
          }
        }
        Meteor.callWithLock("updateSetting", "type", type._id, "valFilt", valFilt, processErrorLoc(63));
      }
    };
  },
  updateRequired: function(type, filterSet){
    return {
      filter: filterSet.reqFilt,
      update: function(field, values){
        const valFilt = type.valFilt;
        for (let i=0; i< valFilt.length; i++) {
          if(valFilt[i]._id == filterSet._id){
            valFilt[i].reqFilt = values;
          }
        }
        Meteor.callWithLock("updateSetting", "type", type._id, "valFilt", valFilt, processErrorLoc(64));
      }
    };
  }
});

Template.appTypeDataConstraintsValueRow.events({
  'click .event_deleteFilter': function(event, template){
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('data_constraint_delete_confirm_title'),
      title:  Locale.translate('data_constraint_delete_confirm'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, (valid)=>{
      if(valid){
        const newValFilt = [];
        const oldValFilt = template.data.type.valFilt;
        for (let i=0; i< oldValFilt.length; i++) {
          if(!oldValFilt[i]._id == template.data.filterSet._id){
            newValFilt.push(oldValFilt[i]);
          }
        }
        Meteor.callWithLock("updateSetting", "type", template.data.type._id, "valFilt", newValFilt, processErrorLoc(65));
      }
    });
  }
});
