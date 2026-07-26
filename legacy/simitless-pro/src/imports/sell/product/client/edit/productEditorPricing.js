import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { RecurrenceConfig } from '/imports/tools/recurrenceConfig.js';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import { Quotas } from '/imports/tools/quotas/';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/security/client/checklogged.js';
import './productEditorPricing.html';

//console.log("LOAD productEditorPricing.js");

Template.productEditorPricing.helpers({
  // hasActiveCustomers: function(){
  //   return true; //TODO
  // },
  stripeCreated: function(){
    return new Date(this.created*1000).toISOString();
  }
});


Template.productEditorPricing.events({
  'input .filter_priceNumbers': function(event, template) {
    stopEvent(event, template, this);
    event.target.value = event.target.value.replace(/[^0-9]/g,'');
  },
  'submit .event_createPrice': function(event, template){
    stopEvent(event, template, this);
    var tmpl = template;
    tmpl.$(".event_createPrice button[type=submit]").prop('disabled', true);
    Meteor.callWithLock("createStripeProduct", template.data.product._id, Number.parseFloat(event.target.price.value), event.target.currency.value, event.target.recurrence.value, function(error, result){
      if(!processError(error,268)){
        tmpl.$(".event_createPrice button[type=submit]").prop('disabled', false);
      }
    });

  },
  'click .event_deletePlan': function(event, template){
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('prod_delete_price_point'),
      title: Locale.translate('prod_remove_price_point_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('prod_remove_button'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result) {
        Meteor.callWithLock("deleteStripeProductPricePoint", template.data.product._id, this.id, processErrorLoc(269));
      }
    });
  },
  'click .event_toggleAvailable': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "product", template.data.product._id, "avail", !template.data.product.avail, processErrorLoc(270));
  },
});
