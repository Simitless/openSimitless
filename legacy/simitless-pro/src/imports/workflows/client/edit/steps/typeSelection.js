import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import '/imports/tools/client/validationColors/';
import './typeSelection.html';

//console.log("LOAD typeSelection.js");

Template.typeSelection.events({
  'change .event_setValue': function(event, template){
    stopEvent(event, template, this);
    if(template.data.currentVal != event.target.value)
      template.data.update(event.target.value);
  }
});
