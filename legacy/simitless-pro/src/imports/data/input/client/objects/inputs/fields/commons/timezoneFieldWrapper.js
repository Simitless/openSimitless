import { Template } from 'meteor/templating';
import '/imports/data/input/client/objects/inputs/fields/timezone/timezone.js';
import '../tags.css';
import '/imports/style/glowBox.css';
import './timezoneFieldWrapper.html';

Template.timezoneFieldWrapper.events({
  'submit .event_preventRedirect': function(event, template){
    stopEvent(event, template, this);
  },
  'click .event_dismissEditPopover': function(event, template){
    stopEvent(event, template, this);
    template.data.callbacks.dismiss();
  }
});
