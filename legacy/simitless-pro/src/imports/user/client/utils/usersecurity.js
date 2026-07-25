import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { RegexpValidate } from '/imports/tools/regexpValidate.js';
import { UserConnections } from '/imports/database/collections/userconnections.js';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './usersecurity.html';

//console.log("LOAD usersecurity.js");

Template.usersecurity.events({
	'click .event_prefillEmail': function(event, template){
		Meteor.setTimeout(() => {
			const user = Meteor.user();
			if(user && user.emails && user.emails[0])
				$("input#email").val(user.emails[0].address);
		}, 1000);
	},
	// "click .event_relaunchSetup": function(event, template){
	// 	 stopEvent(event, template, this);
	// 	 const button = template.$(".event_relaunchSetup");
	// 	 const prevButtonContent = deactivatebutton(button);
	// 	 Meteor.call("resetInfoBot", function(error, result){
 // 		 		processError(error);
 // 				reactivatebutton(button, prevButtonContent);
 // 				Router.go("/w/");
	// 	 });
	// }
});


Template.changePassword.onCreated(function(){
	this.showOldPassword = new ReactiveVar(false);
	this.showNewPassword = new ReactiveVar(false);
});

Template.changePassword.events({
	'mousedown .event_showOldPassword, touchstart .event_showOldPassword': function(event, template){
		stopEvent(event, template, this);
		template.showOldPassword.set(true);
	},
	'mouseup .event_showOldPassword, touchend .event_showOldPassword': function(event, template){
		stopEvent(event, template, this);
		template.showOldPassword.set(false);
	},
	'mousedown .event_showNewPassword, touchstart .event_showNewPassword': function(event, template){
		stopEvent(event, template, this);
		template.showNewPassword.set(true);
	},
	'mouseup .event_showNewPassword, touchend .event_showNewPassword': function(event, template){
		stopEvent(event, template, this);
		template.showNewPassword.set(false);
	},
	'submit .event_changePassword': async function(event, template){
		stopEvent(event, template, this);
		const {default: toastr} = await import('/imports/tools/client/toastr.js');
		if(RegexpValidate.password(event.target.newpass.value)){
			Accounts.changePassword(event.target.oldpass.value, event.target.newpass.value, async function(error) {
				if(error){
					toastr.error('Error changing password. ('+error.reason+')');
				}else{
					event.target.oldpass.value = '';
					event.target.newpass.value = '';
					toastr.success('Password Changed');
				}
			});
		}else{
			toastr.warning(Locale.translate('accounts_placeholder_password_error'));
		}
	},
});

Template.emailManagement.helpers({
  getDomain(email){
		// console.log("email", email);
		if(email && email.length > 0){
			const splitted = email.split('@');
			if(splitted && splitted.length > 1)
				return 'https://'+splitted[1];
		}
	}
});

Template.emailManagement.events({
	'click .event_reSendEmail': function(event, template){
		stopEvent(event, template, this);
		Meteor.call('sendVerificationEmail', this.email, async function(error, result){
			if(!processError(error, 513)){
				const {default: toastr} = await import('/imports/tools/client/toastr.js');
				toastr.success('Email Sent');
			}
		});
	},
	'click .event_removeEmail': function(event, template){
		stopEvent(event, template, this);
		Meteor.call('removeEmailUser', this.email, processErrorLoc(514));
	},
	'submit .event_addEmail': function(event, template){
		stopEvent(event, template, this);
		Meteor.call('addEmailUser', event.target.newemail.value, function(error, result){
			if(!processError(error, 515)){
				$('#newemail').val('');
			}
		});

	},
});

Template.userSessions.onCreated(function () {
  this.autorun(() =>{
    this.subscribe("userConnections");
  })
});

Template.userSessions.helpers({
  loggedinSession() {
    return UserConnections.find({ userId: Meteor.user()._id });
  },
  // country(){
  //   return Template.currentData().geoData && Template.currentData().geoData.country || "unknown";
  // },
  currentConnection() {
    return Template.currentData()._id === Meteor.default_connection._lastSessionId;
  }
});

Template.userSessions.events({
  "click .event_logoutOtherClients"(event, template) {
    stopEvent(event, template, this);
    Meteor.logoutOtherClients();
  }
});

Template.delAccount.helpers({
	workspacesResponsible: function(){
		const workspaces = _.union(SystemRoles.getGroupsForUser(Meteor.user(), "org-billing"), SystemRoles.getGroupsForUser(Meteor.user(), "org-rights"));
		if(workspaces.length > 0)
			return workspaces;
		else
			return false;
	}
});

Template.delAccount.events({
	"submit .event_deleteAccountForm": async function(event, template){
		stopEvent(event, template, this);
		const user = Meteor.user();
		const isNameMatched = (event.target.fullname && (event.target.fullname.value == user.profile.name)) || _.isEmpty(user.profile.name);

		const text = "Feedback on deleting account form: " + event.target.explain.value
			+ ((isNameMatched)? "\n\n\n Name match, account will be deleted.": "\n\n\n Name does not match, account will not be deleted.")
			+ "\n\n\n\n\n\n" + JSON.stringify(user, null, 2);

		Meteor.callWithLock("sendFeedbackEmail", user && user.emails && user.emails[0] && user.emails[0].address, "Deleting account feedback", text, processErrorLoc(314));

		const {default: toastr} = await import('/imports/tools/client/toastr.js');
		if(isNameMatched){
			toastr.success(Locale.translate('user_deleting_account'), Locale.translate('user_deleting_account_title'));
			const button = template.$(".target_deleteAccountButton");
			const prevButtonContent = deactivatebutton(button);

			Meteor.callWithLock("deleteUser", function(error, template){
				if(!processError(error,315)){
					Router.go('/');
				}else{
					reactivatebutton(button, prevButtonContent);
				}
			});
		}else{
			toastr.warning(Locale.translate('user_confirm_with_full_name'), Locale.translate('user_confirm_with_full_name_title'));
		}
	}
});
