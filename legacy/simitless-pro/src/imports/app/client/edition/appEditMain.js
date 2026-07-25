import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { Products, ProductsHistory, ProductSub } from '/imports/database/collections/products.js';
import { AppViewsConfig } from '/imports/app/viewsSettings.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Session } from 'meteor/session';
import Confirmation from '/imports/tools/client/confirmation/';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import '/imports/tools/client/templateImport/';
import '/imports/tools/client/validationColors/';
import '/imports/components/client/translationSwitch.js';
import '/imports/tools/uploadZone/client/uploadZone.js';
import 'bootstrap-select';
import 'bootstrap-select/dist/css/bootstrap-select.min.css';
import '/imports/style/selectPickerCorrections.css';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { Random } from 'meteor/random';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import '/imports/tools/client/blazeHelpers/remote.js';
import '/imports/tools/client/accordionToggler/';
import './appEditMain.html';
import './appEditMain.css';

//console.log("LOAD appEditMain.js");

Template.appEditMain.onCreated(function(){
	const template = this;
	template.showSmtpPassword = new ReactiveVar(false);

	template.modelsTags = new ReactiveVar([]);

	template.autorun(async function () {
		const context = Template.currentData();
		if(context && context.app && context.app.model){
			try{
				template.modelsTags.set(await Meteor.callAsync('getModelsTags', Locale.currentEditLanguage(context.app)));
			}catch(e){
				console.log("no tags to load... Ignoring", e, Locale.currentEditLanguage(context.app));
			}
		}
	});

});

Template.appEditMain.helpers({
	viewName: function(viewCode){
		const view = AppViewsConfig.getView(viewCode)
		if(view)
			return view.name;
	},
	viewOptionData: function(app){
		return {
			app: app,
			view: app.view,
			update: function(viewSettings){
				Meteor.callWithLock("updateSetting", "application", app._id, "view", viewSettings, processErrorLoc(7));
			}
		}
	},
	uploadArgumentsAppIcon: function(app) {
	  return {
	    slingshotDirective: "appIcon",
      authorizationContext: {appId: app._id, wsId: app.orgId},
			visual: "discreet",
			thumbnail: { quality: 0.5, size: "300x300"},
      compressImage: { quality: 0.5, size: "2500x1600"},
	    afterUpload(details) {
	      Meteor.callWithLock("updateAppIcon", app._id, details, async (error) => {
	        if(!processError(error,8)){
						const {default: toastr} = await import('/imports/tools/client/toastr.js');
	          toastr.success(Locale.translate('app_update_icon_toast'), Locale.translate('app_update_icon_toast_title'));
	        }
	      });
	    }
	  };
	},
	uploadArgumentsAppScreenshot: function(app) {
		return {
			slingshotDirective: "appScreenshot",
			authorizationContext: {appId: app._id, wsId: app.orgId},
			visual: "discreet",
			thumbnail: { quality: 0.5, size: "300x300"},
			compressImage: { quality: 0.5, size: "2500x1600"},
			multi: true,
			afterUpload(details) {
				Meteor.callWithLock("addAppScreenshot", app._id, details, async (error) => {
					if(!processError(error,8)){
						const {default: toastr} = await import('/imports/tools/client/toastr.js');
						toastr.success(Locale.translate('app_update_screenshot_toast'), Locale.translate('app_update_screenshot_toast_title'));
					}
				});
			}
		};
	}
});

function pickColor(template, app){
	import('/imports/tools/client/colorPicker/').then(async ()=>{
		const { bootbox } = await import('/imports/tools/client/bootbox.js');
		const modal = bootbox.prompt({
			size: "small",
			title: "Pick a color",
			className: 'colorPickingBootbox',
			value: app.color,
			callback: function (color) {
				// console.log("bootbox return", color);
				if(color){
					Meteor.callWithLock("updateSetting", "application", app._id, "color", color, processErrorLoc(443))
				}
			}
		});
		// https://itsjavi.com/bootstrap-colorpicker/tutorial-Basics.html
		$('div.bootbox.colorPickingBootbox input.bootbox-input').colorpicker({
			format: 'rgb',
			autoInputFallback: false,
			fallbackColor: null,
			useAlpha: false,
			color: app.color,
			// horizontal : true,
			inline: true,
			container: "div.bootbox.colorPickingBootbox .modal-body .bootbox-form"

			// inline: true,
			// container: true,
		});
		// import('node-vibrant').then((Vibrant) => {  // https://www.npmjs.com/package/node-vibrant
		// 	Vibrant.from(template.$('#appLogo')[0])
		// 		.maxColorCount(10)
		// 		.getPalette((colorPalette)=>{
					// selectColor();
		// 		});
		// });

		// extensions: [
		// 	{
		// 		name: 'swatches',
		// 		colors: {
		// 			'tetrad1': '#AAA',
		// 			'tetrad2': '#ABC',
		// 			'tetrad3': '#DEF',
		// 			'tetrad4': '#FFF'
		// 		},
		// 		namesAsValues: false
		// 	}
		// ],
	});
}

async function changeAppPass(template, app){
	const { bootbox } = await import('/imports/tools/client/bootbox.js');
	const modal = bootbox.prompt({
		size: "small",
		title: Locale.translate('application_edit_changePass'),
		className: 'passwordBox',
		// value: GWT.pronounceable(15),
		callback: function (password) {
			if(password && password.replace(/\s/,'').length > 0){
				Meteor.callWithLock("updateSetting", "application", app._id, "passProtect", true, processErrorLoc(560));
				Meteor.callWithLock("setOpenPassphrase", app._id, password || "");
			}else{
				Meteor.callWithLock("updateSetting", "application", app._id, "passProtect", false, processErrorLoc(606));
			}
		}
	});
	$('.passwordBox .bootbox-input').prop('required', true);
}


Template.appEditMain.events({
	// events for app settings edition
	'focus/blur/change/input .event_appnamechanged': throttleInput(function appnamechanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateAppName", template.data.app._id, event.target.value, Session.get("editLang"+template.data.app._id) || template.data.app.lang, function(error, urlid){
			if(!processError(error, 9)){
				Router.setParams({appUrlId: urlid});
			}
		});
	}, {focus: lockField, blur: unlockField}),
	'focus/blur/change/input .event_appdescriptionchanged': throttleInput(function appdescriptionchanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "i18n."+ (Session.get("editLang"+template.data.app._id) || template.data.app.lang) +".desc", event.target.value, processErrorLoc(11));
	}, {focus: lockField, blur: unlockField}),
	'focus/blur/change/input .event_applongdescriptionchanged': throttleInput(function applongdescriptionchanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "i18n."+ (Session.get("editLang"+template.data.app._id) || template.data.app.lang) +".long", event.target.value, processErrorLoc(11));
	}, {focus: lockField, blur: unlockField}),
	'focus/blur/change/input .event_appservicesdescriptionchanged': throttleInput(function appservicesdescriptionchanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "i18n."+ (Session.get("editLang"+template.data.app._id) || template.data.app.lang) +".services", event.target.value, processErrorLoc(11));
	}, {focus: lockField, blur: unlockField}),
	'click .event_deleteScreenshot': function(event, template){
		stopEvent(event, template, this);

		Meteor.callWithLock("deleteAppScreenshot", this.app._id, this.screenshot.key, async (error) => {
			if(!processError(error,672)){
				const {default: toastr} = await import('/imports/tools/client/toastr.js');
				toastr.success(Locale.translate('app_update_screenshot_toast'), Locale.translate('app_update_screenshot_toast_title'));
			}
		});
	},
	'click .event_toggleTemplateTag': function(event, template){
		stopEvent(event, template, this);
		const lang = Session.get("editLang"+template.data.app._id) || template.data.app.lang;
		const values = template.data.app && template.data.app.i18n && template.data.app.i18n[lang] && template.data.app.i18n[lang].tags || [];
		const tag = event.target.dataset.value;
		const index = values.indexOf(tag);
		if(~index){ // if index is valid (>=0)
			values.splice(index, 1); // remove value
		}else{
			values.push(tag); // add value
		}
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "i18n."+ (Session.get("editLang"+template.data.app._id) || template.data.app.lang) +".tags", values, processErrorLoc(581));
	},
	'focus/blur/change/input .event_apptagschanged': throttleInput(function apptagschanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "i18n."+ (Session.get("editLang"+template.data.app._id) || template.data.app.lang) +".tags", event.target.value && event.target.value.split(',').map((v)=>{return v.trim();}) || [], processErrorLoc(377));
	}, {focus: lockField, blur: unlockField}),
	'focus/blur/change/input .event_apphowtochanged': throttleInput(function apphowtochanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "i18n."+ (Session.get("editLang"+template.data.app._id) || template.data.app.lang) +".howto", event.target.value, processErrorLoc(537));
	}, {focus: lockField, blur: unlockField}),

	'change .event_applangchanged': function(event, template){
		stopEvent(event, template, this);
		const oldLang = template.data.app.lang;
		const newLang = event.target.value;
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "lang", newLang, (langChangeError)=>{
			if(!processError(langChangeError, 10)){
				new Confirmation({
					message: Locale.translate('app_edit_migrate_language', {oldLang: Locale.translate('language_'+oldLang), newLang: Locale.translate('language_'+newLang)}),
					title: Locale.translate('app_edit_migrate_language_title'),
					okText: Locale.translate('app_edit_migrate_language_keep'),
					cancelText: Locale.translate('app_edit_migrate_language_migrate'),
					success: !!(template.data.app.i18n && template.data.app.i18n[newLang]), // show red if there is content in the target language
				}, (result) => {
					if(!result)
						Meteor.callWithLock("migrateLanguage", template.data.app._id, oldLang, newLang, processErrorLoc(382));
				});
			}
		});
		Session.set("editLang"+template.data.app._id, event.target.value);
	},
	'change .event_applangschanged': function(event, template){
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "langs", template.$(event.target).val(), processErrorLoc(362));
		Session.set("editLang"+template.data.app._id, event.target.value);
	},
	'click .event_deleteIcon': function(event, template){
		stopEvent(event, template, this);
		Meteor.callWithLock("updateAppIcon", template.data.app._id, null, processErrorLoc(12));
	},
	'click .event_toggleOpenApp': async function (event, template) {
		stopEvent(event, template, this);

		const button = template.$(".event_toggleOpenApp");
		const prevButtonContent = deactivatebutton(button);

		try{
			const newOpenVal = event.target.checked;
			if(newOpenVal){ // only on activation
				const ws = Workspaces.current();
				const { bootbox } = await import('/imports/tools/client/bootbox.js');
				await Locale.addSource('workspace');

				if(!(ws.profile && ws.profile.address)){
					const result = await bootbox.asyncPrompt({
						title: Locale.translate('app_open_info_needed') + ' <br> <b> ' + Locale.translate('ws_main_address') + '</b>',
						centerVertical: true,
						inputType: 'textarea',
						height: 4,
					});
					if(result && result.length > 0){
						await Meteor.callWithLockAsync("updateSetting","workspace", ws._id, 'profile.address', result);
					}else{
						reactivatebutton(button, prevButtonContent);
						return;
					}
				}
				if(!(ws.profile && ws.profile.website)){
					const result = await bootbox.asyncPrompt({
						title: Locale.translate('app_open_info_needed') + ' <br> <b> ' + Locale.translate('ws_website_address') + '</b>',
						centerVertical: true,
					});
					if(result && result.length > 0){
						await Meteor.callWithLockAsync("updateSetting","workspace", ws._id, 'profile.website', result);
					}else{
						reactivatebutton(button, prevButtonContent);
						return;
					}
				}
				if(!(ws.profile && ws.profile.support)){
					const result = await bootbox.asyncPrompt({
						title: Locale.translate('app_open_info_needed') + ' <br> <b> ' + Locale.translate('ws_main_support') + '</b>',
						centerVertical: true,
						inputType: 'textarea',
						height: 4,
					});
					if(result && result.length > 0){
						await Meteor.callWithLockAsync("updateSetting","workspace", ws._id, 'profile.support', result);
					}else{
						reactivatebutton(button, prevButtonContent);
						return;
					}
				}

				// open apps sholud be listed by default
				await Meteor.callWithLockAsync("updateSetting", "application", template.data.app._id, "listed", newOpenVal);
			}
			await Meteor.callWithLockAsync("updateSetting", "application", template.data.app._id, "open", newOpenVal); // market

		}catch(error){
			processError(error,14);
		}finally{
			reactivatebutton(button, prevButtonContent);
		}
	},
	'click .event_toggleSuggestions': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "suggest", event.target.checked, processErrorLoc(15));
	},
	'click .event_toggleListedApp': function (event, template) {
		stopEvent(event, template, this);
		const app = template.data.app;
		if (app.open) {
			if (!app.listed) {
				Meteor.callWithLock("updateSetting", "application", template.data.app._id, "listed", true, processErrorLoc(16));
			}
		} else {
			Meteor.callWithLock("updateSetting", "application", template.data.app._id, "listed", event.target.checked, processErrorLoc(17));
		}
	},
	'click .event_togglePassProtect': async function (event, template) {
		stopEvent(event, template, this);
		if(!template.data.app.passProtect){
			await changeAppPass(template, template.data.app);
		}else{
			//TODO add confirm
			Meteor.callWithLock("updateSetting", "application", template.data.app._id, "passProtect", false, processErrorLoc(555));
		}
	},
	'click .event_changePass': async function (event, template) {
		stopEvent(event, template, this);
		await changeAppPass(template, template.data.app);
	},
	'click .event_togglePassNoCase': async function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "passNoCase", event.target.checked, processErrorLoc(605));
		await changeAppPass(template, template.data.app);
	},

	'click .event_toggleNameCollect': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, ["optionalName", "requireName"], [event.target.checked, false], processErrorLoc(563));
	},
	'click .event_toggleRequireNameCollect': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "requireName", event.target.checked, processErrorLoc(564));
	},
	'click .event_toggleEmailCollect': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, ["optionalEmail", "requireEmail"], [event.target.checked, false], processErrorLoc(565));
	},
	'click .event_toggleRequireEmailCollect': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "requireEmail", event.target.checked, processErrorLoc(566));
	},
	'click .event_togglePhoneCollect': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, ["optionalPhone", "requirePhone"], [event.target.checked, false], processErrorLoc(567));
	},
	'click .event_toggleRequirePhoneCollect': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "requirePhone", event.target.checked, processErrorLoc(568));
	},
	'click .event_toggleAddToWorkspace': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "addToWorkspace", event.target.checked, processErrorLoc(569));
	},

	'focus/blur/change/input .event_apphintchanged': throttleInput(function apphintchanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "i18n."+ (Session.get("editLang"+template.data.app._id) || template.data.app.lang) +".passHint", event.target.value, processErrorLoc(559));
	}, {focus: lockField, blur: unlockField}),
	'click .event_toggleMarketPublish': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "market", !template.data.app.market, processErrorLoc(557));
	},
	'click .event_toggleDisableBread': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "nobread", !template.data.app.nobread, processErrorLoc(445));
	},
	'click .event_toggleDisableFooter': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "nofoot", !template.data.app.nofoot, processErrorLoc(447));
	},
	'click .event_toggleGreyHeader': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "greyhead", !template.data.app.greyhead, processErrorLoc(447));
	},
	'click .event_toggleWhiteLabel': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "wl", !template.data.app.wl, processErrorLoc(444));
	},
	'click .event_toggleColor': function (event, template) {
		stopEvent(event, template, this);
		if(template.data.app.color){
			Meteor.callWithLock("updateSetting", "application", template.data.app._id, "color", null, processErrorLoc(442));
		}else{
			pickColor(template, template.data.app);
		}
	},
	'click .event_pickColor': function (event, template) {
		stopEvent(event, template, this);
		pickColor(template, template.data.app);
	},
	'click .event_toggleEnableSale': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "showSale", !template.data.app.showSale, processErrorLoc(529))
	},
	'click .event_toggleEnableWorkflow': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "showWf", !template.data.app.showWf, processErrorLoc(530))
	},
	'click .event_toggleEnableViz': function (event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "application", template.data.app._id, "showViz", !template.data.app.showViz, processErrorLoc(531))
	},
	'click .event_selectMainView': async function(event, template){
		stopEvent(event, template, this);
		const reactiveContext = new ReactiveVar(template.data);
		template.autorun(()=>{ reactiveContext.set(Template.currentData())});
		await import('/imports/app/client/edition/selectMainView.js');
		const { Popups } = await import('/imports/tools/client/popups/');
		const popup = await Popups.template(Template.selectMainView, {
			data: ()=>{
				const context = reactiveContext.get();
				return {
					app: context.app,
					selectedView: _.extend({}, context.app.view || {}, {
						update: function(viewSettings){
							Meteor.callWithLock("updateSetting", "application", context.app._id, "view", viewSettings, processErrorLoc(18));
							popup.close();
						}
					})
				}
			}, width: "medium"
		});
	},

	'click .event_exportApplication': async function (event, template) {
		stopEvent(event, template, this);

		const button = template.$(".event_exportApplication");
		const prevButtonContent = deactivatebutton(button);

		const { bootbox } = await import('/imports/tools/client/bootbox.js');
			const results = await bootbox.asyncPrompt({
		    title: "What should be included in this export ?",
		    value: ['inclData','inclFiles'],
		    inputType: 'checkbox',
		    inputOptions: [
					{ text: 'Include Data', value: 'inclData'},
		    	{ text: 'Include Files', value: 'inclFiles'},
		    	{ text: 'Incude History', value: 'inclHistory'},
		    	{ text: 'Beautify the JSON export code', value: 'beautifyCode'}
				]
		});

		if(results){
			try{
				const { exportAppDataToFile } = await import('/imports/app/client/edition/tools/exportAppDataToFile.js');
				await exportAppDataToFile(template.data.app, {
					inclData: !!~results.indexOf('inclData'),
					inclFiles: !!~results.indexOf('inclFiles'),
					inclHistory: !!~results.indexOf('inclHistory'),
					beautifyCode: !!~results.indexOf('beautifyCode'),
				});

				const {default: toastr} = await import('/imports/tools/client/toastr.js');
				toastr.success(Locale.translate('done'));
			}catch(error){
				processError(error, 536)
			}
		}
		reactivatebutton(button, prevButtonContent);

	},
	'click .event_importApplication': async function (event, template) {
		stopEvent(event, template, this);
		const button = template.$(".event_importApplication");
		const { loadAppDataForImport } = await import('/imports/app/client/edition/tools/appImporter.js');

		loadAppDataForImport(template.data.app, button);
	},


	'click .event_deleteApplication': async function (event, template) {
		stopEvent(event, template, this);
		const button = template.$(".event_deleteApplication");
		const prevButtonContent = deactivatebutton(button);

		const appId = template.data.app._id;
		const confirmation = template.$('#deleteappconfirm').val();
		if (confirmation == Locale.field(template.data.app, 'name', template.data.app)) {
			new Confirmation({
				message: Locale.translate("app_delete_confirm_text"),
				title: Locale.translate("app_delete_confirm"),
				cancelText: Locale.translate("button_cancel"),
				okText: Locale.translate("button_delete"),
				success: false // whether the button should be green or red
			}, function (result) {
				if (result) {
					Router.go("/w/"+Workspaces.current().urlid+"/");
					Meteor.callWithLock("deleteApplication", appId, async function (error, result) {
						processError(error,19);
						reactivatebutton(button, prevButtonContent);
						if (!error){
							const {default: toastr} = await import('/imports/tools/client/toastr.js');
							toastr.success(Locale.translate("app_deleted_toast"));
						}
					});
				}else{
					reactivatebutton(button, prevButtonContent);
				}
			});
		}else{
			const {default: toastr} = await import('/imports/tools/client/toastr.js');
			if(!confirmation || s.isBlank(confirmation)){
				toastr.warning(Locale.translate('app_type_in_name'));
			}else{
				toastr.warning(Locale.translate('app_name_does_not_match'));
			}
			reactivatebutton(button, prevButtonContent);
		}
	},
	'submit .event_changeSMTP': function(event, template) {
		stopEvent(event, template, this);
		const appId = template.data.app._id;
		const smtp = {
			host: event.target["appsmtp_"+appId].value,
			port: event.target["appsmtpport_"+appId].value,
			user: event.target["appsmtpuser_"+appId].value,
			pass: event.target["appsmtppass_"+appId].value,
		};

		// const quota = event.target["appsmtpquota_"+appId].value;
		// if(quota && quota.length > 0) smtp.quota = quota;
		// const freq = event.target["appsmtpfequency_"+appId].value;
		// if(freq && freq.length > 0) smtp.freq = freq;

		Meteor.callWithLock("updateSetting", "application", template.data.app._id, ['smtp', 'hasSmtp'], [smtp, !!smtp.host], processErrorLoc(523, {confirm: true}));
	},
	'mousedown .event_showSmtpPassword, touchstart .event_showSmtpPassword': function(event, template){
		stopEvent(event, template, this);
		template.showSmtpPassword.set(true);
	},
	'mouseup .event_showSmtpPassword, touchend .event_showSmtpPassword': function(event, template){
		stopEvent(event, template, this);
		template.showSmtpPassword.set(false);
	},
	'submit .event_appCssChanged': function appcsschanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateAppCss", template.data.app._id, event.target.appcss.value, processErrorLoc(522, {confirm: true}));
	},
	'click .event_cleanCss': function appcsschanged(event, template) {
		stopEvent(event, template, this);
		Meteor.callWithLock("updateAppCss", template.data.app._id, null, processErrorLoc(565, {confirm: true}));
	},
	// 'submit .event_appScssChanged': function appscsschanged(event, template) {
	// 	stopEvent(event, template, this);
	// 	//TODO make custom method so that scss is compiled to css
	// 	Meteor.callWithLock("updateAppScss", template.data.app._id, event.target.appscss.value, processErrorLoc(446, {confirm: true}));
	// },
});


Template.appEditMain.onRendered(function(){
  //options: http://silviomoreto.github.io/bootstrap-select/options/
  // this.$('.selectpicker').selectpicker();  // -> build by default by npm package
	//
  this.autorun(()=>{
    const context = Template.currentData();
		// need to wait a second so that the "select" element on the page actually refreshes itself from the data.
		// Then, selectpicker takes the data from there
    Meteor.setTimeout(() => {
			const picker = this.$('.selectpicker');
			if(picker){
				if(Meteor.isMobile){
			    picker.selectpicker('mobile');
			  }

				picker.selectpicker('render');
				picker.selectpicker('refresh');
			}
    }, 1000);
  });
});
