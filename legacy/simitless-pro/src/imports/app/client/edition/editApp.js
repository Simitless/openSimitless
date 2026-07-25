import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Applications } from '/imports/database/collections/applications.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import '/imports/security/client/rightsPanel.js';
import './appeditaccess.js';
import './appEditMain.js';
import './appType.js';
import './editApp.html';

//console.log("LOAD editApp.js");

Template.editAppTabs.events({
	'click .event_goToAppEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "app"});
	},
	'click .event_goToTypeEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type"});
	},
	'click .event_goToUsersEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "users"});
	},
	'click .event_openLogin': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({ls: 'sign-in'});
	}
});
