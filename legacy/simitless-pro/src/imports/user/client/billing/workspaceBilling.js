import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { Quotas } from '/imports/tools/quotas/';
import { VATrates } from '/imports/tools/VATRates.js';
// import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Products } from '/imports/database/collections/products.js';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Users from '/imports/tools/users.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/user/client/billing/utils/VATresidence.js';
import './security/verifiedUser.js';
import './utils/invoiceSummary.js';
import { formatPercentUse, formatBalance, formatPaymentMethod } from '/imports/user/client/billing/tools/formatBilling.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import delay from '/imports/tools/delay.js';
import '/imports/style/real-world.css';
import './workspaceBilling.html';

//console.log("LOAD workspaceBilling.js");

Template.workspaceBilling.helpers({
  formatPercentUse,
  formatBalance,
  formatPaymentMethod,
  numberOfProducts: function(){
    if(this.appIds && this.appIds.length > 0){
      SimLog.findIn(this.appIds);
      return Products.find({appId: {$in: this.appIds}}).count();
    }else
      return 0;
  },
});

Template.workspaceBilling.events({
  'click .event_processPayment': function(event, template){ // same event for changing currency too
    stopEvent(event, template, this);
    const button = template.$(".event_processPayment");
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("updateSubscriptionCustomer", template.data.workspace._id, async function(error){
      if(!processError(error,296)) await delay(500);
      const {default: toastr} = await import('/imports/tools/client/toastr.js');
      reactivatebutton(button, prevButtonContent);
      toastr.success(Locale.translate('bill_complete'));
    });
  },
  'click .event_cancelPlanChange': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("eraseNewBilling", template.data.workspace._id, processErrorLoc(297));
  },
  'click .event_changePayCard': async function(event, template){
    stopEvent(event, template, this);

    const element = template.$(event.currentTarget);
    element.append( '<span class="removableProcessingSpinner">&nbsp;<i class="fas fa-spinner fa-pulse"></i></span>').attr("disabled", "disabled");

    const user = Meteor.user();
    if(user && user.emails && user.emails[0] && user.emails[0].verified){
      // open popup with
      await import('/imports/user/client/billing/collect/paymentDetails.js')
      const { Popups } = await import('/imports/tools/client/popups/');
      let updated = false;
      const popup = await Popups.template(Template.paymentDetails, { data: {
        workspace: template.data.workspace,
        action: {
          updatePaymentMethod: async function(pmId){
            updated = true; // mark update to avoid cancelling later
            // confirm on the server side and save to customer
            await Meteor.callWithLockAsync("confirmPaymentSetupIntent", template.data.workspace._id, pmId, processErrorLoc(298));
            // close window
            await delay(500);
            popup.close();
          },
          closeUpdate: async function(){
            if(!updated){
              await Meteor.callWithLockAsync("cancelPaymentSetupIntent", template.data.workspace._id, processErrorLoc(524));
              popup.close();
            }
          }
        }}, width: "small"
      });

      template.$("span.removableProcessingSpinner").remove();
      element.removeAttr("disabled");

      // try using checkout => tiered plans not supported
      // console.log("STRIPE OBJECT", stripeLib, stripe);
      // const sessionToken = await Meteor.callAsync("createCheckoutSession", ws._id);
      // console.log("sessionToken", sessionToken);
      // try{
      //   const result = await stripe.redirectToCheckout({ sessionId: sessionToken });
      //
      //
      //   // If `redirectToCheckout` fails due to a browser or network
      //   // error, display the localized error message to your customer
      //   // using `result.error.message`.
      //   if(result.error){
      //     alert(result.error.message);
      //   }else{
      //     console.log("successful payment setup", result);
      //   }
      // }catch(exception){
      //   alert(exception.message);
      // }
      //

      // checkout legacy
      //     const element = template.$(event.currentTarget);
      //     element.append( '<span class="removable">&nbsp;<i class="fas fa-spinner fa-pulse"></i></span>').attr("disabled", "disabled");
      //     const ws = this;
      //     const handler = StripeCheckout.configure({
      //       key: Meteor.settings.public.Stripe.publicKey,
      //       image: 'https://s3.amazonaws.com/stripe-uploads/acct_15fxWDEpXrUBna4rmerchant-icon-1437765397660-simitlesslogo_small.png', // stripe recorded image
      //       locale: user && user.profile && user.profile.lang || 'auto',
      //       token: function(token) {
      //         Meteor.callWithLock("updatePaymentMean", ws._id, token.id, processErrorLoc(298));
      //       }
      //     });
      //
      //     // Open Checkout with further options
      //     handler.open({
      //       name: 'Simitless',
      //       description: Locale.translate('bill_payment_description', {workspace_name: ws.name}), //TODO add better description detailing potential order
      //       panelLabel: Locale.translate('bill_payment_label'),
      //       billingAddress: true,
      //       zipCode: true,
      //       email: user.emails[0].address, //we made sure it's a verified email address before payment already
      //       currency: ws.newBilling && ws.newBilling.currency || ws.billing && ws.billing.currency,
      //       // bitcoin: true,
      //       amount: Quotas.estimatedCost(ws.newBilling || ws.billing)*100,
      //       allowRememberMe: true,
      //       opened: () => {
      //         template.$("span.removable").remove();
      //         element.removeAttr("disabled");
      //         // try{ if(_.isFunction(smartlook)) smartlook('disable', true);} catch(error){ if(!Meteor.isDevelopment) console.log("SMARTLOOK ERROR", error)}; // first disable recording so we don't save sensitive data
      //       },
      //       closed: () => {
      //         template.$("span.removable").remove();
      //         // try{ if(_.isFunction(smartlook)) smartlook('disable', false);} catch(error){ if(!Meteor.isDevelopment) console.log("SMARTLOOK ERROR", error)}; // re-enable recording when done with payment window
      //       },
      //     });
      //
      //     $(window).on('popstate', () => {  // TODO move that to template destruction helper?
      //       handler.close();
      //       // try{ if(_.isFunction(smartlook)) smartlook('disable', false);} catch(error){ if(!Meteor.isDevelopment) console.log("SMARTLOOK ERROR", error)}; // re-enable recording when done with payment window
      //     });
    }else{
      alert(Locale.translate('bill_no_email_address'));
    }
  },
  'click .event_removePayCard': function(event, template){
    stopEvent(event, template, this);
    const workspace = this.workspace;
    const paymentMethod = this.paymentMethod;

    const button = template.$('.event_removePayCard');
    const prevButtonContent = deactivatebutton(button);

    new Confirmation({
      message: Locale.translate('pay_remove_method'),
      title: Locale.translate('pay_remove_method_title'),
      okText: Locale.translate('button_delete'),
      cancelText: Locale.translate('button_cancel'),
      success: false,
    }, (result) => {
      if(result)
        Meteor.callWithLock("removePaymentMethod", workspace._id, paymentMethod.id, (error, result) => {
          processError(error, 525);
          reactivatebutton(button, prevButtonContent);
        });
    });
    // old implementation was removing billing rather than just card
    // if(Quotas.estimatedCost(ws.billing) == 0){
    //   Meteor.callWithLock("deleteStripeCustomer", ws._id, processErrorLoc(369));
    // }else{
    //   Meteor.callWithLock("saveBillingSuggestion", ws._id, Quotas.generateBaseValues({options: {
    //   	by: Meteor.userId(),
    //    frequency: ws.billing.frequency,
    //     currency: ws.billing.currency,
    //   }}), processErrorLoc(370));
    // }
  },
  'click .event_setDefaultPayCard': function(event, template){
    stopEvent(event, template, this);
    const workspace = this.workspace;
    const paymentMethod = this.paymentMethod;

    const button = template.$('.event_setDefaultPayCard');
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("setPaymentMethodDefault", workspace._id, paymentMethod.id, (error, result) => {
      processError(error, 528);
      reactivatebutton(button, prevButtonContent);
    });
  },
  'click .event_changeVAT': async function(event, template){
    stopEvent(event, template, this);
    await import('/imports/user/client/billing/utils/VATinput.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.VATinput, { data: {
      countryPreselection: template.data.workspace.residence && template.data.workspace.residence.inferred,
      action: {
        saveVATdetails: function(VIESValidated){
          Meteor.callWithLock("updateVATnumber", template.data.workspace._id, VIESValidated, processErrorLoc(304));
        }
      }}, width: "small"
    });
  },
  'click .event_removeVAT': function(event, template){
    stopEvent(event, template, this);
    const button = template.$('.event_removeVAT');
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("updateVATnumber", template.data.workspace._id, null, (error, result) => {
      processError(error,366);
      reactivatebutton(button, prevButtonContent);
    });
  },
  'click .event_changeAddress': async function(event, template){
    stopEvent(event, template, this);
    const ws = template.data.workspace;
    const user = Meteor.user();
    await import('/imports/user/client/billing/utils/addressInput.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.addressInput, { data: {
      countryPreselection: (ws && ws.residence && ws.residence.inferred) || null,
      billName: (user && user.profile && user.profile.name && (user.profile.name + ((ws.name)? ' - '+ ws.name : ''))) || ws.name || null ,
      action: {
        saveAdressDetails: function(address){
          Meteor.callWithLock("updateBillingAddress", ws._id, address, processErrorLoc(526));
        }
      }}, width: "small"
    });
  },
  'click .event_removeAddress': function(event, template){
    stopEvent(event, template, this);
    const button = template.$('.event_removeVAT');
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("updateBillingAddress", template.data.workspace._id, null, (error, result) => {
      processError(error,527);
      reactivatebutton(button, prevButtonContent);
    });
  },
  'click .event_cancelSubscription': function(event, template){
    stopEvent(event, template, this);
    const ws = template.data.workspace;
    Meteor.callWithLock("saveBillingSuggestion", ws._id, Quotas.generateBaseValues({lang: ws.lang, options: {
      by: Meteor.userId(),
      currency: ws.billing.currency,
      frequency: ws.billing.frequency
    }}), processErrorLoc(299));
  },
  'click .event_applyVoucher': async function(event, template){
    stopEvent(event, template, this);
    await import('/imports/user/client/billing/utils/applyVoucher.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.applyVoucher, {data: {workspace: template.data.workspace}, width: "small"});
  },
});
