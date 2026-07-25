import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { Session } from 'meteor/session'
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { Random } from 'meteor/random';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import Confirmation from '/imports/tools/client/confirmation/';
import copy from 'copy-to-clipboard';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import sortable from 'jquery-ui-sortable';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import '/imports/data/input/client/templates/progressDataMigration.js';
import '/imports/data/calculation/client/calculationEditor.js';
import '/imports/tools/client/templateImport/';
import '/imports/security/client/rightsPanel.js';
import '/imports/security/client/noaccess.js';
import '/imports/tools/client/validationColors/';
import '/imports/components/client/translationSwitch.js';
import '/imports/tools/history/client/openHistory.js';
import '/imports/tools/client/accordionToggler/';
import '../typeSelector/selectType.js';
import './appTypeDataConstraints.js';
import './appTypeObjectConstraints.js';
import './editAppTypeItem.js';
import './newType.js';
import './appType.html';
import './appedittree.css';
import './noType.css';
import './appType.css';

//console.log("LOAD appType.js");

Template.appType.helpers({
  topParentType: function(type){
    if(type && type.prts && type.prts[0])
      return Types.findOne({_id: type.prts[0]});
    else return type;
  },
	isTabType: function (type, id) {
		if (type){
			if (type.prts && type.prts[0])
				return Types.findOne({ _id: type.prts[0] })._id == id;
			else return type._id == id;
		}
	}
});

Template.appType.events({
  'click .event_newType': async function (event, template) {
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.newType, {data: {app: this.app}, width: "medium"});
  },
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+this._id+".details"});
  },
  'click .event_goToTypeEditTree': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+this._id});
  },
  'click .event_goToTreeEdit': function(event, template){
    stopEvent(event, template, this);
    if(template.data.type){
      if(template.data.type.prts && template.data.type.prts.length > 0){
        Router.setQueryParam({edit: "type."+template.data.type.prts[0]});
      }else{
        Router.setQueryParam({edit: "type."+template.data.type._id});
      }
    }
  },
  "click .event_popupinfo": async function(event, template){
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.infoPopup(null, template.data.type, template.data.app); // object, type, app
  },
  // 'click .event_openHistory': function(event, template){
  //   stopEvent(event, template, this);
  //   Router.setQueryParam({history: event.currentTarget.dataset.history});
  // }
  "click .event_scrollLeft": function(event, template){
    stopEvent(event, template, this);
    template.$('.scroller-left').fadeIn('slow');
    template.$('.scroller-right').fadeOut('slow');

    template.$('.list').animate({left:"+="+template.widthOfHidden()+"px"},'slow',function(){});
  },
  "click .event_scrollRight": function(event, template){
    stopEvent(event, template, this);
    template.$('.scroller-right').fadeIn('slow');
    template.$('.scroller-left').fadeOut('slow');

    template.$('.list').animate({left:"-="+template.getLeftPosi()+"px"},'slow',function(){});
  },
});

Template.appType.onRendered(function () {
  this.$('.sortable-list').sortable({
		items: ".sortable-item",
		handle: ".sortable-item-handle",
		stop(event, ui) {
			const before = ui.item.prev().get(0);
			const currid = ui.item.get(0).dataset.typeid;
			let currOrder = ui.item.get(0).dataset.order;
			if (before && before.dataset && before.dataset.order){
				currOrder = (before.dataset.order > currOrder) ? parseInt(before.dataset.order, 10) : parseInt(before.dataset.order, 10) + 1;
			}else{
				currOrder = 0;
      }
			Meteor.callWithLock("updateOrder", "type", currid, currOrder, processErrorLoc(20));
		}
	});

  // tabs scroller
  // this.widthOfList = ()=>{
  //   let itemsWidth = 0;
  //   $('.list a').each(()=>{
  //     const itemWidth = $(this).outerWidth();
  //     itemsWidth+=itemWidth;
  //   });
  //   return itemsWidth;
  // };
  //
  // const scrollBarWidths = 40;
  // this.widthOfHidden = ()=>{
  //   return (($('.wrapper').outerWidth())-this.widthOfList()-this.getLeftPosi())-scrollBarWidths;
  // };
  //
  // this.getLeftPosi = ()=>{
  //   return $('.list').position().left;
  // };
  //
  // this.reAdjust = ()=>{
  //   if ((this.$('.wrapper').outerWidth()) < this.widthOfList()) {
  //     this.$('.scroller-right').show().css('display', 'flex');
  //   }
  //   else {
  //     this.$('.scroller-right').hide();
  //   }
  //
  //   if (this.getLeftPosi()<0) {
  //     this.$('.scroller-left').show().css('display', 'flex');
  //   }
  //   else {
  //     this.$('.item').animate({left:"-="+this.getLeftPosi()+"px"},'slow');
  //   	this.$('.scroller-left').hide();
  //   }
  // }
  //
  // this.reAdjust();
  // this.$(window).on('resize',(e)=>{this.reAdjust();});
});

Template.editTypeDetails.helpers({
	isDisplayField: function (type) {
		if (type.prts) {
			const parent = Types.findOne({ _id: type.prts[type.prts.length - 1] });
			return (parent && parent.displ) ? !!~parent.displ.indexOf(type._id) : false;
		} else
			return false;
	},
  isDisplayColorField: function (type) {
    if (type.prts) {
      const parent = Types.findOne({ _id:  type.prts[type.prts.length - 1] });
      return (parent && parent.displc && parent.displc == type._id);
    } else
      return false;
  },
  isDirectField: function (type) {
    if (type.prts) {
      const parent = Types.findOne({ _id: type.prts[type.prts.length - 1] });
      return (parent && parent.direct) ? !!~parent.direct.indexOf(type._id) : false;
    } else
      return false;
  },
	defaultPageSize: function(asCode){
		return (asCode && SystemFields.getDefaultPageSize(asCode)) || FilterTools.DEFAULTPAGE.SIZE;
	}
});

Template.editTypeDetails.onRendered(function(){
	this.$('input[name=typename]').select();
});

Template.editTypeDetails.events({
	// events for app settings edition
	'focus/blur/change/input .event_namechanged': throttleInput(function namechanged(event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "i18n."+(Session.get("editLang"+template.data.app._id) || template.data.app.lang)+".name", event.target.value, processErrorLoc(33));
  }, {focus: lockField, blur: unlockField}),
	'focus/blur/change/input .event_descriptionchanged': throttleInput(function descriptionchanged(event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "i18n."+(Session.get("editLang"+template.data.app._id) || template.data.app.lang)+".desc", event.target.value, processErrorLoc(34));
  }, {focus: lockField, blur: unlockField}),
	'focus/blur/change/input .event_pageSizeChanged': throttleInput(function pageSizeChanged(event, template) {
    stopEvent(event, template, this);
    const val = event.target.value;
    if(!!val){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "pageSize", Math.max(FilterTools.DEFAULTPAGE.MIN, Math.min(FilterTools.DEFAULTPAGE.MAX, val)), processErrorLoc(35));
    }else{
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "pageSize", null, processErrorLoc(36));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_unitchanged': throttleInput(function unitchanged(event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "i18n."+(Session.get("editLang"+template.data.app._id) || template.data.app.lang)+".unit", event.target.value, processErrorLoc(37));
  }, {focus: lockField, blur: unlockField}),
	'click .event_toggleDisplayAsField': function (event, template) {
		stopEvent(event, template, this);
		if (template.data.type.prts) {
			const parentId = template.data.type.prts[template.data.type.prts.length - 1];
			const parent = Types.findOne({ _id: parentId });
			if (parent) {
				if (parent.displ && !!~parent.displ.indexOf(template.data.type._id))
					Meteor.callWithLock("removeSetting", "type", parentId, "displ", template.data.type._id, processErrorLoc(38));
				else
					Meteor.callWithLock("addSetting", "type", parentId, "displ", template.data.type._id, processErrorLoc(39));
			}
		}
	},
  'click .event_toggleDisplayColorAsField': function (event, template) {
    stopEvent(event, template, this);
    if (template.data.type.prts) {
      const parentId = template.data.type.prts[template.data.type.prts.length - 1];
      const parent = Types.findOne({ _id: parentId });
      if (parent) {
        if (parent.displc && parent.displc == template.data.type._id)
          Meteor.callWithLock("updateSetting", "type", parentId, "displc", null, processErrorLoc(595));
        else
          Meteor.callWithLock("updateSetting", "type", parentId, "displc", template.data.type._id, processErrorLoc(595));
      }
    }
  },
  'click .event_changeAutoField': function (event, template) {
    stopEvent(event, template, this);
    const value = event.target.value;
    Meteor.callWithLock("changeAutoField", this.type._id, this.autofield.auto, (!!value && value) || null, processErrorLoc(604));
  },
  'click .event_toggleDirectAccess': function (event, template) {
    stopEvent(event, template, this);
    if (template.data.type.prts) {
      var parentId = template.data.type.prts[template.data.type.prts.length - 1];
      var parent = Types.findOne({ _id: parentId });
      if (parent) {
        if (parent.direct && !!~parent.direct.indexOf(template.data.type._id))
          Meteor.callWithLock("removeSetting", "type", parentId, "direct", template.data.type._id, processErrorLoc(491));
        else
          Meteor.callWithLock("addSetting", "type", parentId, "direct", template.data.type._id, processErrorLoc(492));
      }
    }
  },
  'click .event_toggleDirect': function(event, template){
		stopEvent(event, template, this);
    if(template.data.type.direct && !!~template.data.type.direct.indexOf('_id')){
      Meteor.callWithLock("removeSetting", "type", template.data.type._id, "direct", '_id', processErrorLoc(487));
    }else{
      Meteor.callWithLock("addSetting", "type", template.data.type._id, "direct", '_id', processErrorLoc(493));
    }
	},
  'click .event_toggleBarcode': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "barcode", !template.data.type.barcode, processErrorLoc(494));
  },
  'click .event_toggleNoOpenBtn': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noOpen", !template.data.type.noOpen, processErrorLoc(643));
  },
  'click .event_changeOpenScreen': function(event, template){
    stopEvent(event, template, this);
    const value = event.target.value;
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "openScreen", (((value == 'popup' || value == 'full') && value) || null), processErrorLoc(496));
  },
  'click .event_changePopMode': function(event, template){
    stopEvent(event, template, this);
    const value = event.target.value;
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "popMode", (((value == 'edit' || value == 'view') && value) || null), processErrorLoc(505));
  },
  'click .event_toggleNoTitleMain': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noTitleMain", !template.data.type.noTitleMain, processErrorLoc(543));
  },
  'click .event_toggleNoPrintBtn': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noPrintBtn", !template.data.type.noPrintBtn, processErrorLoc(544));
  },
  'click .event_toggleNoImportBtn': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noImportBtn", !template.data.type.noImportBtn, processErrorLoc(544));
  },
  'click .event_toggleNoExportBtn': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noExportBtn", !template.data.type.noExportBtn, processErrorLoc(544));
  },
  'click .event_toggleNoSearch': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noSearch", !template.data.type.noSearch, processErrorLoc(545));
  },
  'click .event_toggleNoBulk': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noBulk", !template.data.type.noBulk, processErrorLoc(554));
  },
  'click .event_toggleNoViewSwitch': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noViewSwitch", !template.data.type.noViewSwitch, processErrorLoc(546));
  },
  'click .event_toggleNoColSelect': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noColSelect", !template.data.type.noColSelect, processErrorLoc(547));
  },
  'click .event_toggleNoRsltCount': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noRsltCount", !template.data.type.noRsltCount, processErrorLoc(548));
  },
  'click .event_toggleNoPageSize': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noPageSize", !template.data.type.noPageSize, processErrorLoc(548));
  },
  'click .event_toggleNoTreeBtn': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noTreeBtn", !template.data.type.noTreeBtn, processErrorLoc(549));
  },
  'click .event_toggleNoSaveBtn': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noSaveBtn", !template.data.type.noSaveBtn, processErrorLoc(550));
  },
  'change .event_changePopupWidth': function(event, template){
    stopEvent(event, template, this);
    const value = event.target.value;
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "popupWidth", (((value == 'xsmall' || value == 'small' || value == 'large' || value == 'xlarge') && value) || null), processErrorLoc(588));
  },
  'click .event_toggleNoBtnLabel': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noBtnLabel", !template.data.type.noBtnLabel, processErrorLoc(587));
  },
  'click .event_toggleMvDelBtn': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "mvDelBtn", !template.data.type.mvDelBtn, processErrorLoc(551));
  },
  'click .event_toggleNoNavFoot': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noNavFoot", !template.data.type.noNavFoot, processErrorLoc(563));
  },
  'click .event_toggleNoCreateFoot': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noCreateFoot", !template.data.type.noCreateFoot, processErrorLoc(621));
  },
  'click .event_toggleNoCopyFoot': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noCopyFoot", !template.data.type.noCopyFoot, processErrorLoc(621));
  },
  'click .event_toggleNoFootCopyright': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noFootCopyright", !template.data.type.noFootCopyright, processErrorLoc(576));
  },
  'click .event_toggleNoBacklinkDisplay': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noBacklinkDisplay", !template.data.type.noBacklinkDisplay, processErrorLoc(577));
  },
  'click .event_toggleNoTitleMenu': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noTitleMenu", !template.data.type.noTitleMenu, processErrorLoc(564));
  },
  'click .event_toggleNoTitleForm': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noTitleForm", !template.data.type.noTitleForm, processErrorLoc(575));
  },
	'click .event_toggleRequired': function(event, template){
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "type", template.data.type._id, "req", !template.data.type.req, processErrorLoc(40));
	},
  'click .event_toggleUnique': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "unique", !template.data.type.unique, processErrorLoc(483));
  },
	'click .event_toggleTypeOverride': function(event, template){
		stopEvent(event, template, this);
		const typeId =  template.data.type._id;
		if(!template.data.type.override){
			Meteor.callWithLock("updateSetting", "type", typeId, "override", true, function(error, result){
				if(!processError(error, 41)){
					Router.setQueryParam({edit: "type."+typeId+".users"});
				}
			});
		}else {
			new Confirmation({
				message: Locale.translate("type_override_remove_confirm", {"type_name": Locale.field(template.data.type, 'name', template.data.app)}),
				title: Locale.translate("type_override_remove_confirm_title"),
				cancelText: Locale.translate("button_cancel"),
				okText: Locale.translate("type_override_remove"),
				success: true // whether the button should be green or red
			}, function (result) {
				if (result) {
					Meteor.callWithLock("updateSetting", "type", typeId, "override", false, processErrorLoc(47));
				}
			});
		}
	},
	'click .event_toggleTypeCalculated': function(event, template){
		stopEvent(event, template, this);
		const typeId =  template.data.type._id;
		const appUrlId = template.data.app.urlid;
		if(!template.data.type.calc){
			Meteor.callWithLock("updateSetting", "type", typeId, ['calc', 'ro', 'initcalc', 'manualcalc'], [true, true, false, false], function(error, result){
				processError(error,42);
				if(template.data.embedded) template.data.close && template.data.close(); // dismiss popup before going to the full system in case it's embedded
				if(!error && _.isEmpty(template.data.type.formula))
					Router.setQueryParam({edit: "type."+typeId+".formula"});
			});
		}else {
			new Confirmation({
				message: Locale.translate("type_calc_remove_confirm", {"type_name": Locale.field(template.data.type, 'name', template.data.app)}),
				title: Locale.translate("type_calc_remove_confirm_title"),
				cancelText: Locale.translate("button_cancel"),
				okText: Locale.translate("type_calc_remove"),
				success: true // whether the button should be green or red
			}, function (result) {
				if (result) {
					Meteor.callWithLock("updateSetting", "type", typeId, ["calc", "ro"], [false, false], processErrorLoc(43));
				}
			});
		}
	},
  'click .event_toggleTypeInitCalc': function(event, template){
    stopEvent(event, template, this);
    const typeId =  template.data.type._id;
    const appUrlId = template.data.app.urlid;
    if(!template.data.type.initcalc){
      Meteor.callWithLock("updateSetting", "type", typeId, ['initcalc', 'calc', 'manualcalc'], [true, false, false], function(error, result){
        processError(error,601);
        if(template.data.embedded) template.data.close && template.data.close(); // dismiss popup before going to the full system in case it's embedded
        if(!error && _.isEmpty(template.data.type.formula))
          Router.setQueryParam({edit: "type."+typeId+".formula"});
      });
    }else {
      new Confirmation({
        message: Locale.translate("type_calc_remove_confirm", {"type_name": Locale.field(template.data.type, 'name', template.data.app)}),
        title: Locale.translate("type_calc_remove_confirm_title"),
        cancelText: Locale.translate("button_cancel"),
        okText: Locale.translate("type_calc_remove"),
        success: true // whether the button should be green or red
      }, function (result) {
        if (result) {
          Meteor.callWithLock("updateSetting", "type", typeId, "initcalc", false, processErrorLoc(602));
        }
      });
    }
  },
  'click .event_toggleTypeManualCalc': function(event, template){
    stopEvent(event, template, this);
    const typeId =  template.data.type._id;
    const appUrlId = template.data.app.urlid;
    if(!template.data.type.manualcalc){
      Meteor.callWithLock("updateSetting", "type", typeId, ['manualcalc', 'calc', 'initcalc'], [true, false, false], function(error, result){
        processError(error,645);
        if(template.data.embedded) template.data.close && template.data.close(); // dismiss popup before going to the full system in case it's embedded
        if(!error && _.isEmpty(template.data.type.formula))
          Router.setQueryParam({edit: "type."+typeId+".formula"});
      });
    }else {
      new Confirmation({
        message: Locale.translate("type_calc_remove_confirm", {"type_name": Locale.field(template.data.type, 'name', template.data.app)}),
        title: Locale.translate("type_calc_remove_confirm_title"),
        cancelText: Locale.translate("button_cancel"),
        okText: Locale.translate("type_calc_remove"),
        success: true // whether the button should be green or red
      }, function (result) {
        if (result) {
          Meteor.callWithLock("updateSetting", "type", typeId, "manualcalc", false, processErrorLoc(644));
        }
      });
    }
  },
	'click .event_toggleTypeReadOnly': function(event, template){
		stopEvent(event, template, this);
    if(template.data.type.ro){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "ro", false, processErrorLoc(44));
    }else{
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, ["ro","inlineedit"], [true,false], processErrorLoc(624));
    }
	},
	'click .event_toggleTypeHidden': function(event, template){
		stopEvent(event, template, this);
		Meteor.callWithLock("updateSetting", "type", template.data.type._id, "hide", !template.data.type.hide, processErrorLoc(45));
	},
  'click .event_toggleNoDB': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "nodb", !template.data.type.nodb, processErrorLoc(486));
  },
  'click .event_toggleNoTitle': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "notitle", !template.data.type.notitle, processErrorLoc(488));
  },
  'click .event_toggleNoIcon': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noicon", !template.data.type.noicon, processErrorLoc(489));
  },

  'click .event_toggleInlineEdit': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "inlineedit", !template.data.type.inlineedit, processErrorLoc(596));
  },
  'click .event_toggleNoHistory': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "nohistory", !template.data.type.nohistory, processErrorLoc(561));
  },
  'click .event_toggleNoGreen': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "nogreen", !template.data.type.nogreen, processErrorLoc(508));
  },
  'click .event_toggleNoIndication': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noindic", !template.data.type.noindic, processErrorLoc(490));
  },
  'click .event_toggleNoFrameData': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noframe", !template.data.type.noframe, processErrorLoc(542));
  },

  'click .event_toggleNoPad': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "noPad", !template.data.type.noPad, processErrorLoc(553));
  },
  'click .event_toggleAddHr': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "addHr", !template.data.type.addHr, processErrorLoc(603));
  },
  'change .event_setForceWidth': function(event, template){
    stopEvent(event, template, this);
    const newVal = parseInt(event.target.value);
    const isWide = SystemFields.isWideField(template.data.type.as);
    const canHaveMultiple = SystemFields.canHaveMultipleData(template.data.type.as);
    const normalSize = isWide || (canHaveMultiple && 12) || 6;
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "forceWidth", (newVal ==  normalSize)? null : newVal, processErrorLoc(552));
  },
  'click .event_toggleDisplayAsTab': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "tab", !template.data.type.tab, processErrorLoc(452));
  },
	'click .event_editTypePopup': async function(event, template){
		stopEvent(event, template, this);
		if(template.data.embedded) template.data.close && template.data.close(); // dismiss popup before showing box in case the form is in edit mode
		const reactiveContext = new ReactiveVar(template.data);
		template.autorun(()=>{ reactiveContext.set(Template.currentData())});
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.selectType, {
      data: ()=>{
        const context = reactiveContext.get();
        return{
          app: context.app,
          type: context.type,
          event: "typeSelect",
        };
      }, width: "medium"
    });
	},
	'change .event_linkSubNodeSelected': function (event, template) {
		stopEvent(event, template, this);
		var value = event.target.value;
		if (template.data.type.link != value) {
			console.log("event_linkSubNodeSelected 1", template.data.type);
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
						Meteor.callWithLock("changeTypeDisplayAs", template.data.type._id, template.data.type.as, value, processErrorLoc(419));
					}
				});
			}else{
				// Meteor.callWithLock("updateSetting", "type", template.data.type._id, "link", value, processErrorLoc(24));
				Meteor.callWithLock("changeTypeDisplayAs", template.data.type._id, template.data.type.as, value, processErrorLoc(417));
			}
		}
	},
  'click .event_toggleLinkCreate': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "linkcreate", ((!template.data.type.linkcreate) && Random.secret()) || null, processErrorLoc(671));
  },
  'click .event_copyLink': async function(event, template){
    stopEvent(event, template, this);

    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    if(copy(event.target.href,{
        debug: Meteor.isDevelopment,
        message: Locale.translate('data_press_copy'),
      })){
        toastr.success(Locale.translate('data_copied'));
    }else{
      toastr.error(Locale.translate('data_cannot_copy'));
    }
  },
	'click .event_deleteType': function (event, template) {
		stopEvent(event, template, this);
		var typeId = template.data.type._id;
		if(template.data.type && template.data.type.prts && template.data.type.prts.length > 0){
			var parentId = template.data.type.prts[template.data.type.prts.length-1];
		}
		var appId = template.data.type.appId;

		new Confirmation({
			message: Locale.translate("type_delete_confirm_text", {"type_name": Locale.field(template.data.type, 'name', template.data.app)}),
			title: Locale.translate("type_delete_confirm_title"),
			cancelText: Locale.translate("button_cancel"),
			okText: Locale.translate("button_delete"),
			success: false // whether the button should be green or red
		}, (result) => {
			if (result) {
				Meteor.callWithLock("deleteType", typeId, processErrorLoc(46));
				if(template.data.embedded){
					template.data.close && template.data.close(); // dismiss popup before showing box in case the form is in edit mode
				}else{
					Router.setQueryParam({edit: "type"});
				}
			}
		});
	},
	// 'click .event_navigateAway': function(event, template){
	// 	if(template.data.embedded) template.data.close && template.data.close(); // dismiss popup before going to the full system in case it's embedded
	// },
	'click .event_goToCalcEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type."+template.data.type._id+".formula"});
	},
	'click .event_goToUsersEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type."+template.data.type._id+".users"});
	},
	'click .event_goToConstraintsEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type."+template.data.type._id+".constraints"});
	},
  'click .event_goToTransformsEdit': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({edit: "type."+template.data.type._id+".transform"});
	},
});
