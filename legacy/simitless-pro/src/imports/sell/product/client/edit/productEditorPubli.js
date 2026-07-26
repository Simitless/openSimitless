import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Products, ProductsHistory, ProductSub } from '/imports/database/collections/products.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { Session } from 'meteor/session'
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import '/imports/security/client/checklogged.js';
import '/imports/components/client/translationSwitch.js';
import '/imports/tools/uploadZone/client/uploadZone.js';
import './productEditorPubli.html';

//console.log("LOAD productEditorPubli.js");

Template.productEditorPubli.helpers({
  // hasActiveCustomers: function () {
  //   return true; //TODO
  // },
  uploadArguments(product) {
    return {
      slingshotDirective: "productImage",
      authorizationContext: {appId: product.appId, wsId: product.orgId},
      visual: "discreet",
      thumbnail: { quality: 0.5, size: "300x300"},
      compressImage: { quality: 0.5, size: "2500x1600" },
      afterUpload(details) {
        Meteor.callWithLock("updateProductImage", product._id, details, async (error, result) => {
          if (!processError(error,271)) {
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('prod_image_updated'), Locale.translate('prod_image_updated_title'));
          }
        });
      }
    }
  }
});

Template.productEditorPubli.events({
  'focus/blur/change/input .event_editProductDescription': throttleInput(function editProductDescription(event, template){
    Meteor.callWithLock("updateSetting", "product", template.data.product._id, "i18n."+(Session.get("editLang"+template.data.app._id) || template.data.app.lang)+".desc", event.currentTarget.value, processErrorLoc(272));
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_editProductFullDetails': throttleInput(function editProductFullDetails(event, template){
    Meteor.callWithLock("updateSetting", "product", template.data.product._id, "i18n."+(Session.get("editLang"+template.data.app._id) || template.data.app.lang)+".full", event.currentTarget.value, processErrorLoc(273));
  }, {focus: lockField, blur: unlockField}),
  'click .event_deleteIcon': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateProductImage", template.data.product._id, null, processErrorLoc(274));
  },
  'click .event_toggleAvailable': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "product", template.data.product._id, "avail", !template.data.avail, processErrorLoc(275));
  },
});
