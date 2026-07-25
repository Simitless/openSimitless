import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types } from '/imports/database/collections/types.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import Users from '/imports/tools/users.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import '../table/table.js';
import '/imports/data/input/client/templates/createDataButton.js';
import '/imports/data/input/client/templates/filterExplain.js';
import './panel.html';

//console.log("LOAD panel.js");

Template.panel.onCreated(function(){
	const template = this;
	template.autorun(()=>{
		const context = Template.currentData();
		if(!context.listItAll){
			template.selectedDataId = new ReactiveVar();
			if(context && context.parent && context.type && context.type._id && context.parent[context.type._id] && context.parent[context.type._id][0])
				template.selectedDataId.set(context.parent[context.type._id][0]);
		}
	});
	template.autorun(()=>{
		const context = Template.currentData();
		// console.log("panel context", context);
		if(context && context.parent && context.type && context.type._id && context.parent[context.type._id] && context.parent[context.type._id][0]){
			// Meteor.subscribeTemplate(template, 'data.display', context.type._id, context.parent[context.type._id][0]);
			template.subscription = Data.mutualizedDisplayValueSubscription.subscribe(template, context.type._id, context.parent[context.type._id]);
		}
	});
});

Template.panel.helpers({
	panelObjectDisplVal: function(type, parent){
		if(parent[type._id]){
			SimLog.findIn(parent[type._id]);
			var ret = DataManager.getCollection(type._id).findOne({_id: {$in: parent[type._id]}, typeId: type._id}, {fields: {displ: 1, displc: 1}});
			if(ret)
				return ret.displ;
		}
	},
});

Template.panel.events({
	"click .event_popupinfo": async function(event, template){
		stopEvent(event, template, this);
		const { Popups } = await import('/imports/tools/client/popups/');
		await Popups.infoPopup(this.parent, this.type, this.app); // object, type, app
	},
	"click .event_popuphelp": async function(event, template){
		stopEvent(event, template, this);
		const { Popups } = await import('/imports/tools/client/popups/');
		Popups.helpPopup(this.parent, this.type, this.app); // current object {type, value, parent}
	},
	"click .event_popupqr": async function(event, template){
		stopEvent(event, template, this);
		const { Popups } = await import('/imports/tools/client/popups/');
		await Popups.qrPopup(); // current object {type, value, parent}
	},
	"click .event_selectFromMulti": async function(event, template){
		stopEvent(event, template, this);
		template.$('.show').removeClass('show');

		const { selectARecord } = await import('/imports/tools/client/selectRecords.js');
		template.selectedDataId.set(await selectARecord({
			appId: template.data.app._id,
			parent: template.data.parent,
			typeId: template.data.type._id,
			message: Locale.translate('data_select_from_list'),
			selected: template.selectedDataId.get()
		}) || template.selectedDataId.get()); // avoid unselecting by assigning the same value
	},
	"click .event_deleteRecord": function(event, template){
		stopEvent(event, template, this);
		const dataId = template.selectedDataId.get();
		if(dataId){
			const data = DataManager.getCollection(template.data.type._id).findOne({_id: dataId});
			new Confirmation({
				message: (!s.isBlank(data.displ))? Locale.translate('data_delete_confirm_value' ,{displ: data.displ}) : Locale.translate('data_delete_confirm') ,
	      title: Locale.translate('data_delete_confirm_title'),
	      cancelText: Locale.translate('button_cancel'),
	      okText: Locale.translate('button_delete'),
				success: false // whether the button should be green or red
			}, (result) => {
				if(result){
					// change currently displayed item in panel
					template.selectedDataId.set(_.without(((template.data.parent && template.data.type && template.data.type._id && template.data.parent[template.data.type._id] && template.data.parent[template.data.type._id]) || []), dataId)[0] || null);

					//delete item
					Meteor.callWithLock("deleteData", data.typeId, data._id, processErrorLoc(198));
				}
			});
		}
	},
	'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
		const type = Types.findOne({_id: template.data.parent.typeId});
		goToEditRecord({
			app: template.data.app,
      type,
      dataId: template.data.parent._id,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
			tab: template.data.type.tab? template.data.type._id: null,
      pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
    });
  },
	'click .event_goToTypeEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type."+template.data.type._id});
		// ((template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && template.data.type.prts[0]) || )
	},
});
