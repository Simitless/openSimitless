import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { DottedFields } from '/imports/tools/dottedFields.js';
import Users from '/imports/tools/users.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './userpreference.html';

Template.userpreference.helpers({

});

Template.userpreference.events({
  'click .event_toggleValue': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "user", this._id, event.target.attributes["dbfield"].value, event.target.checked, processErrorLoc(313))
	},
  'focus/blur/change/input .event_userValueChanged': _.debounce(function(event, template) {
    stopEvent(event, template, this);
    const dbfield = event.target.attributes["dbfield"].value;
    const value = event.target.value;
    if (value != DottedFields.get(template.data, dbfield)){
      Meteor.callWithLock("updateSetting", "user", Meteor.userId(), dbfield, value, (error, result)=>{
        if(!processError(error, 538) && dbfield == 'profile.lang'){ // process error and if no error and the field is language, also switch language of ui
          Locale.setLanguage(value);
        }
      });
    }
  }, 1000),
});
