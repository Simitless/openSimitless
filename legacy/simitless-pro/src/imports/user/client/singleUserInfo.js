import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import Users from '/imports/tools/users.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/avatar/avatar.js';
import './singleUserInfo.html';

//console.log("LOAD singleUserInfo.js");

Template.singleUserInfo.onCreated(function () {
	this.autorun(() => {
    const userId = Template.currentData().userId;
		this.subscribe("user.basics", userId);
	});
});

Template.singleUserInfo.helpers({
	getUserApps(user) {
    SimLog.findIn(SystemRoles.getGroupsForUser(user, "app-view"));
		return Applications.find({$or: [
			{ _id: { $in: SystemRoles.getGroupsForUser(user, "app-view") || [] } },
			{orgId: {$in: Workspaces.find({billUsr: user._id}, {fields: {_id: 1}}).map(w => w._id) || []}}
		]}, {sort: {orgId: 1}});
	},
});

Template.singleUserInfo.events({
	'submit .event_saveDistributor': function(event, template){
		stopEvent(event, template, this);
		Meteor.call('setUserDistributor', template.data.userId, {
			periods: Number.parseInt(event.target.periods.value),
			rate: Number.parseInt(event.target.rate.value),
			active: true
		}, async (error, result)=>{
			if(!processError(error,673)){
				const {default: toastr} = await import('/imports/tools/client/toastr.js');
				toastr.success("Period "+event.target.periods.value+", rate "+event.target.rate.value+" -> saved.");
			}
		});
	},
	'click .event_enableDistributor': function(event, template){
		stopEvent(event, template, this);
		Meteor.call('setUserDistributor', template.data.userId, {
			periods: 3,
			rate: 10,
			active: true
		});
	},
	'click .event_endDistributor': function(event, template){
		stopEvent(event, template, this);
		Meteor.call('setUserDistributor', template.data.userId, {
			periods: 0,
			rate: 0,
			active: false
		});
	}
});
