import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import Users from '/imports/tools/users.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { loadChat, isChatLoaded } from '/imports/tools/client/loadchat.js';
import rwindow from '/imports/tools/client/rwindow.js';
import { installPrompt } from '/imports/tools/client/installable/';
import './headerContent.html';
import './headerContent.css';
import '/imports/style/squareButtons.css';
import '/imports/tools/client/avatar/avatar.js';
import '/imports/style/roundedBtn.css';

//console.log("LOAD headerContent.js");

Template.headerContent.helpers({
	isChatLoaded: function(){
		return isChatLoaded.get();
	},
});

Template.headerContent.events({
	'click .drawer-contents a': function(event, template){
		if(rwindow.screen('lt', 'large')){
			$('.drawer').drawer('toggle');
		}
	},

	'click .event_signup'(event, template) {
		stopEvent(event, template, this);
		Router.setQueryParam({ls: 'sign-in'});
	},
	'click .event_showLogin'(event, template) {
		stopEvent(event, template, this);
		Router.setQueryParam({ls: 'sign-in'});
	},
	'click .event_logout'(event, template) {
		Meteor.logout(function() { Router.go('/welcome')});
	},
	'click .event_openLogin': function (event, template) {
		stopEvent(event, template, this);
		Router.setQueryParam({ls: 'sign-in'});
	},
	//show the dialog to send create a new notification for someone
	'click .event_changeLanguage': async function (event, template) {
		stopEvent(event, template, this);
		Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
		await import('/imports/components/client/languageSelect.js');
		const { Popups } = await import('/imports/tools/client/popups/');
		await Popups.template(Template.languageSelect,{width: "medium"});
	},
	'click .event_dismissWelcome': function(event, template){
		$('#headerDrawer.drawer.open').drawer("hide");
	},
	'click .event_alreadySavedPopup': async function(event, template){
		stopEvent(event, template, this);
		const { Popups } = await import('/imports/tools/client/popups/');
		await Popups.alreadySaved();
	},
	'click .event_loadChat': function(event, template){
		stopEvent(event, template, this);

		// TODO propose help from workspace support contact details if in a workspace instead of directly loading chat...
		if(!isChatLoaded.get() || !Tawk_API){
			template.$('.event_loadChat').html('<i class="fas fa-spinner fa-pulse fa-lg"></i>')
			loadChat({toggleOpen: true});
		}else Tawk_API.toggle();
	},
	'click .event_installPWA': function(event, template){
    stopEvent(event, template, this);
    installPrompt();
  }
});
