import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { Session } from 'meteor/session'
import { RegexpValidate } from '/imports/tools/regexpValidate.js';
import slidePanel from '/imports/tools/client/slidePanel/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './feedback.html';

Template.feedbackform.helpers({
	namePrefill: function () {
		if(Meteor.userId() && Accounts.isSignedUp()){
			return Meteor.user().profile.name;
		}else return "";
	},
	emailPrefill: function () {
		const user = Meteor.user();
		if(user && user.emails && user.emails[0] && Accounts.isSignedUp()){
			return user.emails[0].address;
		}else return "";
	}
});

Template.feedbackform.events({
	'click .event_closeFeedback': function (event, template) {
		stopEvent(event, template, this);
		slidePanel.closePanel();
	},
	'submit #feedbackform': function (event, template) {
		stopEvent(event, template, this);
		console.log("feedbackform", event, template);
		var name = template.$("#feedbackname"); //get user's name
		var userEmail = template.$("#feedbackemail"); //get user's email
		if (!RegexpValidate.email(userEmail.val())) { 				//regex tester which checks if the email is valid, if not, it will display an error message beneath, else, proceed forward
			$(".feedback-response").text(Locale.translate('feedback_not_valid_email'));
			$(".feedback-response").css("color", "red");
		} else {
			if ($(".feedback-response").css("color") === "red") { //this is actually unnecessary
				$(".feedback-response").css("color", "#959595");
			}
			var userCategory =template.$("#feedbackcategory").find(":selected"); //get user's Category
			var userMessage = template.$("#feedbacktext"); 					//get user's Message
			var critical = false; //temp implementation
			var appState = "";
			//get user's Checkboxes
			//go through each selected checkbox and change stuff depending on what was selected
			template.$("input[type=checkbox]:checked").each(function () {
				switch ($(this).val()) {
					case "critical": critical = true; //break; by default, include app state on critical issues
					case "appstate":
						for (let key in Session.keys) {
							appState += (key + " => " + Session.keys[key] + "\n\n");
						}
						break;
				}
			});

			var username = (Meteor.userId())?Meteor.user().username:""; //actual username from Meteor.user().username

			//message will send as email
			var text =
				"" + name.val() + "("+username+") <"+userEmail.val()+"> on url "+ window.location.href + " sends a message:  " +
				"\n\n" + userMessage.val() +
				"\n\n App State: \n\n" + appState;

			var subSubject = userCategory.text();
			if (critical) {
				subSubject = " ==> CRITICAL <== ";
			}
			var subject = "Feedback form: " + subSubject; //our subject to the email
			var from = name.val() + "("+username+") <"+userEmail.val()+">"; //send from who it is

			console.log("message formed", subject, from, text);
			Meteor.callWithLock("sendFeedbackEmail", from, subject, text, async function (error, result) {
				processError(error,213);
				if (result & !error) { //want to send a notification to the user who submitted the feedback form
					const {default: toastr} = await import('/imports/tools/client/toastr.js');
					toastr.success(Locale.translate('feedback_submitted'), Locale.translate('feedback_thank_you'));
					slidePanel.closePanel(); //close the feedback form
				}
			});
		}
	}
});
