import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Blaze } from 'meteor/blaze';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Notifications } from '/imports/database/collections/notifications.js';
import { Invitations } from '/imports/database/collections/invitations.js';
import '/imports/tools/client/templateImport/';
import Users from '/imports/tools/users.js';
import rwindow from '/imports/tools/client/rwindow.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './header-bootstrap-drawer.css';
import './header-bootstrap-drawer.js';
import './header.html';
import './header.css';
import '/imports/style/animate.css';
import '/imports/style/fixedGlow.css';

//console.log("LOAD header.js");

const toastNotification = _.throttle(async function(){
	if(Router.getRouteName() != 'notifications'){
		const {default: toastr} = await import('/imports/tools/client/toastr.js');
		toastr.success("<a href='"+Router.currentLocale()+"/notifications'>"+Locale.translate('notif_you_received')+"</a>", Locale.translate('notif_new'));
	}
}, 30000);

const toastInvitation = _.throttle(async function(){
	if(Router.getRouteName() != 'invitations'){
		const {default: toastr} = await import('/imports/tools/client/toastr.js');
		toastr.success("<a href='"+Router.currentLocale()+"/invitations'>"+Locale.translate('invite_you_received')+"</a>", Locale.translate('invite_new'));
	}
}, 30000);

Template.header.onCreated(function () {
	const template = this;
	template.loadDrawer = new ReactiveVar(false);

	template.notificationSubscription = null;
	template.invitationSubscription = null;

	template.autorun(() => {
		if(Accounts.isSignedUp()){
			template.subscribe("HeaderNotificationsCount");
			template.notificationSubscription = template.subscribe("HeaderNotifications"); //we subscribe to the only header relevant notifications (they are kinda the same as notification page)
		}
	});

	template.autorun(() => { //now notificationSubscription want to track when the "initialization phase" is over and we can actually track "new" stuff
		if (Meteor.userId() && Accounts.isSignedUp() && template.notificationSubscription && template.notificationSubscription.ready()) { //whenever our subscription is ready, then we want to run our observer query
			Notifications.find({ $and: [{ to: Meteor.userId() }, { unread: true }] }).observeChanges({
				added: (id, doc)=>{
					//console.log("OBSERVER 8 ADDED");
					toastNotification();
				}
			});
		}
	});

	template.invitationSubscription = null;

	// template.autorun(() => {
		// const useremails = Meteor.user() && Meteor.user().emails; // rerun subscribe when user changes as count publication is not reactive on emails becoming verified // TOO MUCH REFRESH AS IT 'changes" EVERY TIME USER STATUS CHANGES
		template.subscribe("header.invitations.count");
		template.invitationSubscription = template.subscribe("header.invitations"); //we subscribe to the only header relevant invitations (they are kinda the same as invitation page)
	// });

	template.autorun(() => { //now we want to track when the "initialization phase" is over and we can actually track "new" stuff
		if (Meteor.userId() && Accounts.isSignedUp() && template.invitationSubscription && template.invitationSubscription.ready()) { //whenever our subscription is ready, then we want to run our observer query
			let query = Invitations.find({ to: Meteor.userId() });
			query.observeChanges({ added: (id, doc)=>{ toastInvitation(); } });
		}
	});

	// template.showAgain = new ReactiveVar(false);
	template.autorun(() =>{
		const user = Meteor.user();
		const lang = Locale.getLanguage();
		// const showAgain = Template.instance().showAgain.get(); //var tu trigger re-run
		Meteor.setTimeout(_.throttle(()=> {
			SimLog.timeout(31);
			if(user){
				if(window.history.length < 5){ // only for early pages
					const hasLanguageDefault = user.profile && user.profile.lang;
					const currentIsDefault = hasLanguageDefault && (user.profile.lang == Locale.getLanguage());
					Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
					if(hasLanguageDefault && !currentIsDefault){
						// console.log("hasLanguageDefault but not current", hasLanguageDefault, currentIsDefault, hasLanguageDefault && user.profile.lang, Locale.getLanguage());
						const lang = Locale.translate('language_'+hasLanguageDefault, {lang: Locale.currentUserLocale()});
						if('lang_default_cta' != Locale.translate('lang_default_cta', {lang: lang})){
							Meteor.langPopoverTarget = template.$('.target_popupLanguageMismatch');
							Meteor.langPopoverTarget.popover({
								// container: 'body',
								title: Locale.translate('lang_default', {lang: lang})+"<i id=\"lang-not-default\"></i>",
								content: `<p>${Locale.translate('lang_default_text', {lang: lang})}</p> <div class="text-right"><a class="btn btn-sm btn-link event_dismissLangCallout"><i class="fas fa-times fa-lg fa-fw"></i>${Locale.translate('lang_no_change', {lang: lang})}</a><a class="btn btn-sm btn-primary event_selectLangCallout"><i class="fas fa-language fa-lg fa-fw"></i> ${Locale.translate('lang_default_cta', {lang: lang})}</a></div>`,
								html: true,
								placement: 'auto',
								boundary: 'viewport',
								trigger: 'manual',
							});

							// when popover's content is shown
							Meteor.langPopoverTarget.on('shown.bs.popover', function() {
								$(".event_selectLangCallout").on('click', function(){
									Locale.setLanguage(hasLanguageDefault);
									Meteor.langPopoverTarget.popover('dispose');
								});
						    $(".event_dismissLangCallout").on('click', function(){
									Meteor.langPopoverTarget.popover('dispose');
						    });
							});

							// when popover's content is hidden
							Meteor.langPopoverTarget.on('hidden.bs.popover', function(){
							    // clear listeners
						    $(".event_selectLangCallout").off('click');
								$(".event_dismissLangCallout").off('click');
							});

							Meteor.langPopoverTarget.popover('show');
						};
					}else if(!hasLanguageDefault){
						const matchLanguages = _.intersection(window.navigator.languages, Locale.availableLanguages);
						const matchLanguageNotCurrent = matchLanguages.length > 0 && matchLanguages[0].split("-")[0] != Locale.getLanguage().split("-")[0]; // if root language is not matching
						if(matchLanguageNotCurrent){
							const newLang = matchLanguages[0];
		 					const lang = Locale.translate('language_'+newLang, {lang: Locale.currentUserLocale()});
							if('lang_favorite_cta' != Locale.translate('lang_favorite_cta', {lang: lang})){

								Meteor.langPopoverTarget = template.$('.target_popupLanguageMismatch');
								Meteor.langPopoverTarget.popover({
									// container: 'body',
									title: Locale.translate('lang_favorite', {lang: lang})+"<i id=\"lang-not-default\"></i>",
									content: `<p>${Locale.translate('lang_favorite_text', {lang: lang})}</p> <div class="text-right"><a class="btn btn-sm btn-link event_dismissLangCallout"><i class="fas fa-times fa-lg fa-fw"></i>${Locale.translate('lang_no_change', {lang: lang})}</a><a class="btn btn-sm btn-primary event_selectLangCallout"><i class="fas fa-language fa-lg fa-fw"></i> ${Locale.translate('lang_favorite_cta', {lang: lang})}</a></div>`,
									html: true,
									placement: 'auto',
									boundary: 'viewport',
									trigger: 'manual',
								});

								// when popover's content is shown
								Meteor.langPopoverTarget.on('shown.bs.popover', function() {
									$(".event_selectLangCallout").on('click', function(){
										Locale.setLanguage(newLang);
										Meteor.langPopoverTarget.popover('dispose');
										Meteor.callWithLock("updateSetting", "user", Meteor.userId(), "profile.lang", newLang, processErrorLoc(214));
									});
							    $(".event_dismissLangCallout").on('click', function(){
										Meteor.langPopoverTarget.popover('dispose');
										Meteor.callWithLock("updateSetting", "user", Meteor.userId(), "profile.lang", Locale.getLanguage(), processErrorLoc(215));
							    });
								});

								// when popover's content is hidden
								Meteor.langPopoverTarget.on('hidden.bs.popover', function(){
								    // clear listeners
							    $(".event_selectLangCallout").off('click');
									$(".event_dismissLangCallout").off('click');
								});

								Meteor.langPopoverTarget.popover('show');
							}
						 }
					 }
				 }else{
					 Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
				 }
			 }
		},30000),5000);
	});
});

Template.header.events({
	'click #headerDrawer': function(event, template){
		Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
		template.loadDrawer.set(true);
		// Meteor.setTimeout(()=> {
		// 	SimLog.timeout(33);
		// 	template.showAgain.toggle(); //toggle show again language switch in case it changed
		// });
	},
	'click .drawer-contents a': function(event, template){
		if(rwindow.screen('lt', 'large')){
			$('.drawer').drawer('toggle');
		}
	},
	'click .event_prefillEmail': function(event, template){
		Meteor.setTimeout(() => {
			const user = Meteor.user();
			if(user && user.emails && user.emails[0])
				$("input#at-field-email").val(user.emails[0].address);
		}, 1000);
	},
	'click .event_openSignup': function (event, template) {
		stopEvent(event, template, this);
		Router.setQueryParam({ls: 'sign-up'});
	},
	'click .event_openSignupAfter': function (event, template) {
		// opens up the href address on the link, then trigger the signup popup to show
		Meteor.defer(()=>{
			Router.setQueryParam({ls: 'sign-up'});
		});
	},

	'click .event_alreadySavedPopup': function(event, template){
		stopEvent(event, template, this);
		import('/imports/tools/client/popups/').then(async({ Popups })=>{
			await Popups.alreadySaved();
    });
	},
});


Template.header.onDestroyed(function(){
	Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
});
