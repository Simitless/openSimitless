import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './templateQuota.html';

Template.templateQuota.events({
  "submit .event_saveQuotas": function(event, template){
    stopEvent(event, template, this);

    Meteor.callWithLock("setModelQuota", template.data.objectType, template.data.object._id,
    (template.data.objectType == 'type')? {
      numRecords: event.target.numRecords && Number.parseInt(event.target.numRecords.value),
      mbFilesRec: event.target.mbFilesRec && Number.parseFloat(event.target.mbFilesRec.value),
    } : {
      expUsers: event.target.expUsers && Number.parseInt(event.target.expUsers.value),
      simUsers: event.target.simUsers && Number.parseInt(event.target.simUsers.value),
      frequency: event.target.frequency && Number.parseInt(event.target.frequency.value),
    }, processErrorLoc(532));
  }
});
