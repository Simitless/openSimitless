import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Products } from '/imports/database/collections/products.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Session } from 'meteor/session';
import Confirmation from '/imports/tools/client/confirmation/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import '/imports/security/client/noaccess.js';
import '/imports/security/client/checklogged.js';
import '/imports/components/client/loadingSentence.js';
import '/imports/components/client/translationSwitch.js';
import './productEditor.html';
import './edit/productEditorPricing.js';
import './edit/productEditorPubli.js';
import './edit/productEditorSettings.js';
import './edit/productEditorSubscribers.js';

//console.log("LOAD productEditor.js");

Template.productEditorLoader.onCreated(function(){
  this.autorun(()=>{
    if(Router.getParam("productId"))
      Meteor.subscribeTemplate(this, "product.details", Router.getParam("productId"));
  });
});

Template.productEditorLoader.helpers({
  getApp: function(){
    const product = Products.findOne({_id: Router.getParam("productId")})
    if(product)
      return Applications.findOne({_id: product.appId});
  },
  getProduct: function(){
    return Products.findOne({_id: Router.getParam("productId")});
  },
});

Template.productEditor.events({
  'click .event_deleteProduct': function(event, template){
    stopEvent(event, template, this);
    const prod = template.data.product;
    const appUrlId = template.data.app.urlid;

    //TODO add some check for subscribers, and if any, warn deleter that product will only be deleted when all subscribers have finished their time. (also, implement it because for now it may delete right now...)
    new Confirmation({
      message: Locale.translate('prod_delete_confirm', {prod_name: Locale.field(prod, 'name', template.data.app)}),
      title: Locale.translate('prod_delete_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result) {
        Meteor.callWithLock("deleteProduct", prod._id, async function(error){
          if(!processError(error,266)){
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('prod_deleted'));
          }
        });
        Router.go("/a/"+appUrlId+"/product");
      }
    });
  },
  'focus/blur/change/input .event_editProductName': throttleInput(function editProductName(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "product", template.data.product._id, "i18n."+(Session.get("editLang"+template.data.app._id) || template.data.app.lang)+".name", event.currentTarget.value, processErrorLoc(267));
  }, {focus: lockField, blur: unlockField}),
});
