import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { RegexpValidate } from '/imports/tools/regexpValidate.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import Gravatar from '/imports/tools/client/avatar/gravatar.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/avatar/avatar.js';
import '/imports/tools/uploadZone/client/uploadZone.js';
import { buildRefUrl } from '/imports/user/client/utils/buildRefUrl.js';
import './usermain.html';

Template.usermain.onCreated(function(){
	this.previewUrl = new ReactiveVar("");
});

Template.usermain.helpers({
	uploadArguments: function(user) {
		const userId = user._id;
		const template = Template.instance();
		return {
			slingshotDirective: "avatar",
			authorizationContext: {userId: userId},
			thumbnail: { quality: 0.5, size: "150x150" },
			compressImage: { quality: 0.5, size: "1280x800"},
			afterUpload(details) {
				Meteor.callWithLock("updateAvatar", details, async (error) => {
					if (!processError(error,306)) {
						const {default: toastr} = await import('/imports/tools/client/toastr.js');
						toastr.success(Locale.translate('user_avatar_changed'), Locale.translate('user_avatar_changed_title'));
						template.$('#avatarTabs a[href="#avatar"]').tab('show');
					}
				});
			}
		};
	}
});

Template.usermain.events({
	"click .event_deleteAvatar"(event, template) {
		stopEvent(event, template, this);
			if (template.data.profile.avatarUrl) { //we check if the user actually has a profile avatar at all
				new Confirmation({
					message: Locale.translate('user_delete_avatar_confirm'),
					title: Locale.translate('user_delete_avatar_confirm_title'),
					cancelText: Locale.translate('button_cancel'),
					okText: Locale.translate('button_delete'),
					success: false,
				}, function (result) {
					if (result) {
						Meteor.callWithLock("updateAvatar", null, async (error) => {
							if (!processError(error,307)) {
								const {default: toastr} = await import('/imports/tools/client/toastr.js');
								toastr.success(Locale.translate('user_avatar_deleted'), Locale.translate('user_avatar_deleted_title'));
							}
						});
					}
				});
			}
	},
	"focus/blur/change/input .event_newAvatarInput": _.debounce(function newAvatarInput(event, template) {
		stopEvent(event, template, this);
		const currEleValue = event.currentTarget.value; //we also want to get the value the user inputs
		if (currEleValue !== "") { //we check if there was any input at all from user for a new avatar
			if (RegexpValidate.email(currEleValue)) { //now we will run a regex test to see if the input is an email or url
				template.previewUrl.set(Gravatar.imageUrl(Gravatar.hash(currEleValue), {size: 150}));
			} else {
				template.previewUrl.set(currEleValue);
			}
		}
	}, 1000),
	"click .event_setGravatar": function(event, template){
		stopEvent(event, template, this);
		if(template.previewUrl.get()){
			Meteor.callWithLock("updateAvatar", {url: template.previewUrl.get()}, async (error) => {
				if (!processError(error,306)) {
					const {default: toastr} = await import('/imports/tools/client/toastr.js');
					toastr.success(Locale.translate('user_avatar_changed'), Locale.translate('user_avatar_changed_title'));
					template.$('#avatarTabs a[href="#avatar"]').tab('show');
				}
			});
		}
	},
	'focus/blur/change/input .event_userNameChanged': _.debounce(function userNameChanged(event, template) {
		stopEvent(event, template, this);
		const target = template.$(event.target);
		if (event.target.value != template.data.username){
			Meteor.callWithLock("updateUsername", event.target.value, (error, result) =>{
				if(error){
					target && target.removeClass("validation_valid").addClass("validation_error");
				}else{
					target && target.removeClass("validation_error").addClass("validation_valid");
				}
			});
		}else{
			target && target.removeClass("validation_valid").removeClass("validation_error");
		}
	},1000),
	'focus/blur/change/input .event_userValueChanged': _.debounce(function(event, template) {
		stopEvent(event, template, this);
		 if (event.target.value != DottedFields.get(template.data, event.target.attributes["dbfield"].value))
			 Meteor.callWithLock("updateSetting", "user", Meteor.userId(), event.target.attributes["dbfield"].value, event.target.value, processErrorLoc(305));
	},1000),
	'click .event_copyRefLink': async function(event, template){
		stopEvent(event, template, this);

		const {default: copy} = await import('copy-to-clipboard');
		const {default: toastr} = await import('/imports/tools/client/toastr.js');
		if(copy(buildRefUrl(template.data.refcode, Router.currentLocale()),{
				debug: Meteor.isDevelopment,
				message: Locale.translate('data_press_copy'),
			})){
				toastr.success(Locale.translate('data_copied'));
		}else{
			toastr.error(Locale.translate('data_cannot_copy'));
		}
	},
});
