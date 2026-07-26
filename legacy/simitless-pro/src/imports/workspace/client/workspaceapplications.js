import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { Applications } from '/imports/database/collections/applications.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './workspaceapplications.html';
import '/imports/style/imageEffects.css';
import '/imports/style/tiled-wall.css';

//console.log("LOAD workspaceapplications.js");

Template.appTile.events({
	'click .event_joinApp': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("requestJoinApplication", template.data.app._id, async (error) => {
			if(!processError(error,349)){
				const {default: toastr} = await import('/imports/tools/client/toastr.js');
				toastr.success(Locale.translate('ws_request_joint_sent', {name: Locale.field(template.data.app, 'name', template.data.app)}), Locale.translate('ws_request_joint_sent_title'));
			}
		});
	},
	'click .event_leaveApp': function (event, template) {
		stopEvent(event, template, this);
		const appId =  template.data.app._id;
		new Confirmation({
			message: Locale.translate('ws_leave_confirm'),
			title: Locale.translate('ws_leave_confirm_title'),
			cancelText: Locale.translate('ws_leave_confirm_dont'),
			okText: Locale.translate('ws_leave_confirm_do'),
			success: false // whether the button should be green or red
		}, function (result) {
			if (result) {
				Meteor.callWithLock("leaveApplication", appId, processErrorLoc(350));
			}
		});
	},
	'click .event_adminCannotLeave': function (event, template) {
		stopEvent(event, template, this);
		import('/imports/tools/client/popups/').then(async ({ Popups })=>{
			await Popups.adminCannotLeave({ appUrlId: template.data.app.urlid, wsUrlId: template.data.workspace.urlid });
		});
	}
});

Template.listworkspaceapplications.helpers({
	workspaceApps: function (workspaceId) {
		if (workspaceId)
			return Applications.find({ orgId: workspaceId });
	}
});
