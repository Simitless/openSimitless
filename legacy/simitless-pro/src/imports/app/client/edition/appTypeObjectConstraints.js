import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Types } from '/imports/database/collections/types.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/data/input/client/templates/dataFilter.js';
import './appTypeObjectConstraints.html';

//console.log("LOAD appTypeObjectConstraints.js");

Template.appTypeObjectConstraints.helpers({
  updateRequired: function(type){
    return {
      filter: type.reqFilt,
      update: function(field, values){
        Meteor.callWithLock("updateSetting", "type", type._id, "reqFilt", values, processErrorLoc(66));
      }
    };
  }
});
