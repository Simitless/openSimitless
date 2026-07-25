import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Blaze } from 'meteor/blaze';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import sortable from 'jquery-ui-sortable';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/validationColors/';
import '/imports/components/client/translationSwitch.js';
import '../typeSelector/selectType.js';
import './newType.js';
import './editAppTypeItem.html';
import '/imports/style/animate.css';

//console.log("LOAD editAppTypeItem.js");

Template.editAppTypeItem.helpers({
	isLink: function(as) {
		return SystemFields.isFieldType(as, "link");
	},
	isDisplayField: function(type) {
		if (type.prts) {
			var parentId = type.prts[type.prts.length - 1];
			var parent = Types.findOne({ _id: parentId });
			return (parent && parent.displ) ? !!~parent.displ.indexOf(type._id) : false;
		} else
			return false;
	},
});


Template.editAppTypeItem.events({
	'focus/blur/change/input .event_changeName': throttleInput(function changeName(event, template) {
		stopEvent(event, template, this);
		// get data from attributs as it seems not to work using template context. It always gets the top parent type instead...
		const lang = event.target.attributes["data-lang"].value;
		const type = event.target.attributes["data-type"].value;
		const oldValue = event.target.attributes["data-value"] && event.target.attributes["data-value"].value || "";
		if (oldValue != event.target.value) {
			Meteor.callWithLock("updateSetting", "type", type, "i18n."+lang+".name", event.target.value, processErrorLoc(21));
		}
	}, {focus: lockField, blur: unlockField}),
	'click .event_toggleDisplayAsField': function (event, template) {
		stopEvent(event, template, this);
		if (template.data.type.prts) {
			var parentId = template.data.type.prts[template.data.type.prts.length - 1];
			var parent = Types.findOne({ _id: parentId });
			if (parent) {
				if (parent.displ && !!~parent.displ.indexOf(template.data.type._id))
					Meteor.callWithLock("removeSetting", "type", parentId, "displ", template.data.type._id, processErrorLoc(22));
				else
					Meteor.callWithLock("addSetting", "type", parentId, "displ", template.data.type._id, processErrorLoc(23));
			}
		}
	},
	'change .event_linkSubNodeSelected': function (event, template) {
		stopEvent(event, template, this);
		var value = event.target.value;
		if (template.data.type.link != value) {
			console.log("event_linkSubNodeSelected 2", template.data.type);
			const parentType = template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && Types.findOne({_id: template.data.type.prts[template.data.type.prts.length-1]}, {fields: {quotaUse: 1}});
			if(parentType && parentType.quotaUse > 0){
				new Confirmation({
					message: Locale.translate('type_migrate_confirm_linkChange'),
					title: Locale.translate('type_migrate_confirm_title'),
					cancelText: Locale.translate('button_cancel'),
					okText: Locale.translate('type_migrate_button'),
					success: false // whether the button should be green or red
				}, function (result) {
					if (result) {
						Meteor.callWithLock("changeTypeDisplayAs", template.data.type._id, template.data.type.as, value, processErrorLoc(418));
					}
				});
			}else{
				// Meteor.callWithLock("updateSetting", "type", template.data.type._id, "link", value, processErrorLoc(24));
				Meteor.callWithLock("changeTypeDisplayAs", template.data.type._id, template.data.type.as, value, processErrorLoc(24));
			}
		}
	},
	'click .event_deleteType': function (event, template) {
		stopEvent(event, template, this);
		const type = template.data.type;
		const parentId = type && type.prts && (type.prts.length > 0) && (type.prts[type.prts.length-1]);

		new Confirmation({
			message: Locale.translate("type_delete_confirm_text", {"type_name": Locale.field(type, 'name', template.data.app)}),
			title: Locale.translate("type_delete_confirm_title"),
			cancelText: Locale.translate("button_cancel"),
			okText: Locale.translate("button_delete"),
			success: false // whether the button should be green or red
		}, (result) => {
			if (result) {
				Meteor.callWithLock("deleteType", type._id, processErrorLoc(25));
				if(!parentId){
					Router.setQueryParam({edit: "type"});
				}
			}
		});
	},
	'click .event_createTypePopup': async function(event, template){
		stopEvent(event, template, this);
		const reactiveContext = new ReactiveVar(template.data);
		template.autorun(()=>{ reactiveContext.set(Template.currentData())});
		const { Popups } = await import('/imports/tools/client/popups/');
		await Popups.template(Template.newType, {
			data: ()=>{
				const context = reactiveContext.get();
				return {
					app: context.app,
					parent: context.type
				};
			}, width: "medium"
		});
	},
	'click .event_editTypePopup': async function(event, template){
		stopEvent(event, template, this);
		const reactiveContext = new ReactiveVar(template.data);
		template.autorun(()=>{ reactiveContext.set(Template.currentData())});
		const { Popups } = await import('/imports/tools/client/popups/');
		await Popups.template(Template.selectType, {
			data: ()=>{
				const context = reactiveContext.get();
				return {
					app: context.app,
					type: context.type,
					parent: context.parent,
					event: "typeSelect"
				};
			}, width: "medium"
		});
	},
	'click .event_goToTypeEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type."+template.data.type._id+".details"});
	},
	'click .event_goToCalcEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type."+template.data.type._id+".formula"});
	},
	'click .event_goToUsersEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type."+template.data.type._id+".users"});
	},
});


Template.editAppTypeItem.onRendered(function() {
	const template = this;
	// this.templateId = Random.id(); // for debug only

	const initFunction = _.debounce((typeId)=>{ // debounce just in case it's called more than once, but mostly acting as a setTimeout
		// console.log("REFRESH SORTABLE", {sortableId: template.sortableElementId, templateId: template.templateId, template, typeId});
		// clean up previous inits
		if(template.sortableElementId && template.$(template.sortableElementId)){
			template.$(template.sortableElementId).sortable('destroy');
		}
		template.sortableElementId = null;
		// initialize
		if(typeId){
			template.sortableElementId = '.sortableList_' + typeId;
			try{
				template.$(template.sortableElementId).sortable({
					items: '.sortableBranch_' + typeId,
					handle: '.handle_moveField',
					stop: async function (event, ui) {
						let order = 0;
						// get the dragged html element and the one before
						const element = ui.item.get(0);
						const newParent = element.parentElement;
						const before = ui.item.prev().get(0);
						const elementType = Blaze.getData(element).type;
						const oldOrder = elementType.order;

						if(before) {
							const newOrder = Blaze.getData(before).type.order;
							if(newOrder > oldOrder) order = newOrder;
							else order = newOrder+1;
						}
						if(Blaze.getData(newParent).type._id == elementType.prts[elementType.prts.length -1]){
							//simple reorg
							Meteor.callWithLock('updateOrder', 'type', elementType._id, order, processErrorLoc(26));
						}else {
							$(ui.sender).sortable('cancel');
							const {default: toastr} = await import('/imports/tools/client/toastr.js');
							toastr.warning(Locale.translate('type_move_warning_not_supported'), Locale.translate('type_move_warning_not_supported_title'));
						}
					}
				});
			}catch(error){
				console.log("Ignored error: ", error);
			}
		}
	}, 500);

	// two step filtered type to avoid running too much the init function
	this.typeId = null;
	this.autorun(()=>{
		const editTypeId = Router.getQueryParam('edit');
		const context = Template.currentData();
		const newTypeId = (context.type && context.type.as && SystemFields.isFieldType(context.type.as, 'object') && context.type._id) || null
		if(this.typeId != newTypeId){
			this.typeId = newTypeId;
			initFunction(this.typeId);
		}
	});
});
