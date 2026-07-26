import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Types } from '/imports/database/collections/types.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/tools/client/templateImport/';
import './typeMainView.html';

//console.log("LOAD typeMainView.js");

Template.typeMainView_options.events({
  "change .event_selectViewOption": function(event, template){
    stopEvent(event, template, this);
    if(template.data.view.typeId != event.target.value){
      const viewSettings = template.data.view;
      viewSettings.typeId = event.target.value;
      template.data.update(viewSettings);
    }
  }
});
