import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/security/client/rightsPanel.js';
import './manageDataRights.html';

//console.log("LOAD manageDataRights.js");

Template.manageDataRights.events({
  'click .event_toggleDataOverride': function(event, template){
		stopEvent(event, template, this);
		if(!template.data.data.override){
      const ensureDataTypeCreationOnClient = DataManager.getCollection(data.typeId); // https://github.com/meteor/meteor/issues/3025
			Meteor.callWithLock("updateData", "MCUD11", data.typeId, data._id, "override", true, processErrorLoc(203));
		}else {
			new Confirmation({
				message: Locale.translate('data_override_cancel_confirm', {displ: template.data.data.displ}),
				title: Locale.translate('data_override_cancel_confirm_title'),
				cancelText: Locale.translate('button_cancel'),
				okText: Locale.translate('data_override_remove'),
				success: true // whether the button should be green or red
			}, function (result) {
				if (result) {
          const ensureDataTypeCreationOnClient = DataManager.getCollection(template.data.data.typeId); // https://github.com/meteor/meteor/issues/3025
					Meteor.callWithLock("updateData", "MCUD12", template.data.data.typeId, template.data.data._id, "override", false, processErrorLoc(204));
				}
			});
		}
	},
});
