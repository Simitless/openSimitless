import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { VATrates } from '/imports/tools/VATRates.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Users from '/imports/tools/users.js';
import Confirmation from '/imports/tools/client/confirmation/';
import throwError from '/imports/tools/throwError.js';
// import '/imports/user/client/billing/utils/VATresidence.js';
import './security/verifiedUser.js';
import './utils/invoiceSummary.js';
import {formatBalance, formatPaymentMethod} from '/imports/user/client/billing/tools/formatBilling.js';
import './productBilling.html';

//console.log("LOAD productBilling.js");

Template.productBilling.helpers({
  formatBalance,
  formatPaymentMethod,
});

Template.productBilling.events({
  'click .event_changeProductPayCard': function(event, template){
    stopEvent(event, template, this);
    const user = Meteor.user();
    if(user && user.emails && user.emails[0] && user.emails[0].verified){

      const element = template.$(event.currentTarget);
      const tmpl = template;
      element.append( '<span class="removable">&nbsp;<i class="fas fa-spinner fa-pulse"></i></span>').attr("disabled", "disabled");
      console.log("changeProductPayCard", this);
      const prodSub = template.data.subscription;

      const prod = Products.findOne({_id: prodSub.prodId});
      console.log("PROD", prod);
      if(prod){
        const ws = Workspaces.findOne({_id: prod.orgId}, {fields: {name: 1}});
        if(ws){
          const app = Applications.findOne({_id: prod.appId}, {fields: {lang: 1, langs: 1}});
          if(app){
            import('/imports/payments/client/checkout.js').then(({loading})=>{
              loading.then((StripeCheckout)=>{
                const handler = StripeCheckout.configure({
                  key: Meteor.settings.public.Stripe.publicKey,
                  image: 'https://s3.amazonaws.com/stripe-uploads/acct_15fxWDEpXrUBna4rmerchant-icon-1437765397660-simitlesslogo_small.png', // stripe recorded image
                  locale: user && user.profile && user.profile.lang || app && app.lang || 'auto',
                  token: function(token){
                    Meteor.callWithLock("updateProductPaymentMean", prodSub._id, token.id, processErrorLoc(300));
                  }
                });

                const price = _.findWhere(prod.stripe, {id: prodSub.priceId})
                // Open Checkout with further options
                handler.open({
                  name: ws.name,
                  description: Locale.translate('bill_payment_product_description', {product_name: Locale.field(prod, 'name', app)}),
                  panelLabel: Locale.translate('bill_payment_label'),
                  billingAddress: true,
                  zipCode: true,
                  email: user.emails[0].address, //we made sure it's a verified email address before payment
                  currency: price.currency,
                  // bitcoin: true,
                  amount: price.amount,
                  allowRememberMe: true,
                  opened: function(){
                    tmpl.$("span.removable").remove();
                    element.removeAttr("disabled");
                    // try{ if(_.isFunction(smartlook)) smartlook('disable', true);} catch(error){ console.log("SMARTLOOK ERROR", error)}; // first disable recording so we don't save sensitive data
                  },
                  closed: function(){
                    tmpl.$("span.removable").remove();
                    // try{ if(_.isFunction(smartlook)) smartlook('disable', false);} catch(error){ console.log("SMARTLOOK ERROR", error)}; // re-enable recording when done with payment window
                  },
                });

                $(window).on('popstate', function() { // TODO move that to template destruction helper?
                  handler.close();
                  // try{ if(_.isFunction(smartlook)) smartlook('disable', false);} catch(error){ console.log("SMARTLOOK ERROR", error)}; // re-enable recording when done with payment window
                });
              });
            });
          }else throwError(5054, {collection: 'application', dataId: prod.appId, callId: 'e5054_51'});
        }else throwError(5054, {collection: 'workspace', dataId: prod.orgId, callId: 'e5054_50'});
      }else throwError(5054, {collection: 'product', dataId: prodSub.prodId, callId: 'e5054_49'});;
    }else{
      alert(Locale.translate('bill_no_email_address'));
    }
  },
  'click .event_removeProductPayCard': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateProductPaymentMean", this._id, null, processErrorLoc(368));
  },
  'click .event_changeProductVAT': async function(event, template){
    stopEvent(event, template, this);
    const prodSub = this;
    await import('/imports/user/client/billing/utils/VATinput.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.VATinput, { data: {
      countryPreselection: prodSub.residence && prodSub.residence.inferred,
      action: {
        saveVATdetails: function(VIESValidated){
          Meteor.callWithLock("updateProductVATnumber", prodSub._id, VIESValidated, processErrorLoc(365));
        }
      }
    }, width: "small"});
  },
  'click .event_removeProductVAT': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateProductVATnumber", this._id, null, processErrorLoc(367));
  },
  'click .event_processProductPayment': function(event, template){
    stopEvent(event, template, this);
    const button = template.$('.event_processProductPayment');
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("updateSubscriptionProductCustomer", this.subscription._id, (error, result) => {
      processError(error,301);
      reactivatebutton(button, prevButtonContent);
    });

  },
  'click .event_cancelSubReq': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("cancelSubReq", this.subscription._id, processErrorLoc(302));
  },
  'click .event_cancelProductSubscription': function(event, template){
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('bill_cancel_sub_confirm'),
      title: Locale.translate('bill_cancel_sub_confirm_title'),
      cancelText: Locale.translate('bill_cancel_sub_confirm_dont'),
      okText: Locale.translate('bill_cancel_sub_confirm_do'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result){
        Meteor.callWithLock("cancelProductSubscription", this.subscription._id, false);
      }
    });
  },
});
