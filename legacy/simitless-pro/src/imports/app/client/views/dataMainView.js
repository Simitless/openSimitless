import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Types } from '/imports/database/collections/types.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/tools/client/templateImport/';
import './dataMainView.html';

//console.log("LOAD dataMainView.js");

Template.dataMainView_options.events({
  "change .event_selectViewOption": function(event, template){
    stopEvent(event, template, this);
    if(template.data.view.typeId != event.target.value){
      const viewSettings = template.data.view;
      viewSettings.typeId = event.target.value;
      viewSettings.dataId = null; // also reset dataId as the typeId changed
      template.data.update(viewSettings);
    }
  },
  "click .event_selectMainRecord": async function(event, template){
    stopEvent(event, template, this);

    // import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
    // const button = template.$(".event_selectMainRecord");
    // const prevButtonContent = deactivatebutton(button);

    if(template.data.view.typeId){
      const { selectRecords } = await import('/imports/tools/client/selectRecords.js');
      // reactivatebutton(button, prevButtonContent);

      const newDataId = await selectRecords({appId: template.data.app._id, typeId: template.data.view.typeId, message: '<i class="fas fa-info-circle fa-lg"></i> '+Locale.translate('app_view_data_record_tooltip')}) || null;

      if(newDataId && (template.data.view.dataId != newDataId)){
        const viewSettings = template.data.view;
        viewSettings.dataId = newDataId;
        template.data.update(viewSettings);
      }
    } // else error message ? (should not happen anyway as the button should be hidden)
  }
});
