import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Quotas } from '/imports/tools/quotas/';
import { VATrates } from '/imports/tools/VATRates.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Mailer } from '/imports/emails/server/mailer.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import throwError from '/imports/tools/throwError.js';
import stripe from '/imports/payments/server/stripe.js';
import {check, Match} from '/imports/security/extendCheck.js';

import {createStripeCustomer, getWsUserCheck, updateLocalCustomerRecord} from '/imports/payments/server/stripeWsTools.js';
// import {genCustomFields} from '/imports/payments/server/webhooks/stripe/genCustomFields.js';

// const stripeAllowedLang = ['da','de','en','es','fi','fr','it','ja','nb','nl','pl','pt','sv','zh'];

// global .VATrates = VATrates;

Meteor.methods({
  deleteStripeCustomer: async function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    const {ws} = await getWsUserCheck(wsId, {dontCreateStripe: true});

    if(ws){
      if(ws.stripe){
        try{
          const confirmation = await stripe.customers.del(ws.stripe.id);
          if(confirmation.deleted){
            ws.stripe.deleted = true;


            //TODO update residence.vat, residence.paymentMethod,
            // residence.inferred = VATrates.getVATCountryFromResidence(residence) || null; // update or reset
            Workspaces.update({_id: ws._id}, {$push: {oldStripe: ws.stripe}, $unset: {stripe: null, paymentMethods: null, VAT: null}});

            //TODO if billing is not free, set to free and let the user deal with an underprovisioned account
            // a user should not be able to delete account when not free but it's only checked on client side for now
          }
        }catch(error){
          throwError(5070, {message: error.message, details: "deleteStripeCustomer"});
        }
      }
      return true;
    }

    return false;
  },

  getPaymentSetupIntentSecret: async function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    if(wsId){
      const {ws, user} = await getWsUserCheck(wsId);


      const intent = await stripe.setupIntents.create({
        customer: ws.stripe.id,
        // usage: 'off_session', // default

        // description: '', // description presented to the user

        // confirm: true, // only for confirming, not for existing
        // return_url: Meteor.absoluteUrl() + 'user/billing',
        //payment_method: this.stripe.sources.data[0].id, // to edit card details?
        payment_method_types: ['card'], // 'sepa_debit' // 'ach'? https://stripe.com/docs/api/setup_intents/create#create_setup_intent-payment_method_types
        //intent: 'off_session' by default
      });

      Workspaces.update({_id: ws._id}, {$set: {lastSetupIntent: intent.id}});

      return intent.client_secret;
    }
  },
  confirmPaymentSetupIntent: async function(wsId, paymentMethodId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    check(paymentMethodId, Match.OptionalOrNull(String));
    if(wsId){
      const {ws, user} = await getWsUserCheck(wsId);
      if(ws.lastSetupIntent){
        if(paymentMethodId){
          const paymentMethod = await stripe.paymentMethods.attach(
            paymentMethodId, { customer: ws.stripe.id }
          );
          // cards paymentMethods says it's already confirmed
          // const intent =
          // await stripe.setupIntents.confirm(
          //   ws.lastSetupIntent,
          //   {
          //     payment_method: paymentMethodId,
          //     return_url: Meteor.absoluteUrl() + 'user/billing',
          //   }
          // );

          // update residence record
          const residenceUpdate = _.clone(ws.residence) || {};
          if(paymentMethod && paymentMethod.card && paymentMethod.card.country){
            residenceUpdate.payment = paymentMethod.card.country;
          }else{
            residenceUpdate.payment = null;
          }
        // console.log("residence", {paymentMethod, residenceUpdate, workspaceResidence: ws.residence});
          if(residenceUpdate.payment != ws.residence.payment){
            Meteor.call('updateDeclaredResidence', ws._id, residenceUpdate);
          }
        }

        const paymentMethods = await stripe.paymentMethods.list({
          customer: ws.stripe.id,
          type: 'card', // only cards supported for now
          limit: 100,
        });


        const invoice_settings = {
          default_payment_method: paymentMethods && paymentMethods.data && paymentMethods.data[0] && paymentMethods.data[0].id || null
        };

        // // set the invoice number if there are no subscription already
        // // if(!(ws.stripe && ws.stripe.subscriptions && ws.stripe.subscriptions.data && ws.stripe.subscriptions.data.length > 0)){
        //   try{
        //     const invoiceNum = generateNextInvoiceNumber();
        //     console.log("numbering invoice", invoiceNum);
        //     if(invoiceNum){
        //       invoice_settings.custom_fields =  genCustomFields(invoiceNum);
        //     }else throw new Error("No invoice number generated for "+ invoiceNum, {invoiceNum});
        //   }catch(e){
        //     console.error("Error adding invoice number and date", e);
        //   }
        // // }

        // update default payment method
        const customer = await stripe.customers.update(
          ws.stripe.id,
          {invoice_settings},
        );

        Workspaces.update(
          {_id: ws._id},
          {
            $unset: {lastSetupIntent: null},
            $set: {
              stripe: customer,
              paymentMethods:
                (paymentMethods && paymentMethods.data && paymentMethods.data.length > 0 && paymentMethods.data)
                || null
            }
          }
        );
        return true;
      }
    }
  },
  setPaymentMethodDefault: async function(wsId, paymentMethodId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    check(paymentMethodId, String);
    if(wsId){
      const {ws, user} = await getWsUserCheck(wsId);
      // const paymentMethod =


      // update default payment method
      const customer = await stripe.customers.update(
        ws.stripe.id,
        {invoice_settings: { default_payment_method: paymentMethodId}},
      );

      const paymentMethods = await stripe.paymentMethods.list({
        customer: ws.stripe.id,
        type: 'card', // only cards supported for now
        limit: 100,
      });

      Workspaces.update(
        { _id: ws._id},
        { $set:
          {
            stripe: customer,
            paymentMethods:
              (paymentMethods && paymentMethods.data && paymentMethods.data.length > 0 && paymentMethods.data)
              || null
          }
        }
      );

      // update residence record
      if(ws.residence.payment != null){
        const residenceUpdate = _.clone(ws.residence) || {};
        residenceUpdate.payment = null;
        Meteor.call('updateDeclaredResidence', ws._id, residenceUpdate);
      }

    }
  },
  removePaymentMethod: async function(wsId, paymentMethodId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    check(paymentMethodId, String);
    if(wsId){
      const {ws, user} = await getWsUserCheck(wsId);
      // const paymentMethod =
      await stripe.paymentMethods.detach(paymentMethodId);

      const paymentMethods = await stripe.paymentMethods.list({
        customer: ws.stripe.id,
        type: 'card', // only cards supported for now
        limit: 100,
      });

      // update default payment method
      const customer = await stripe.customers.update(
        ws.stripe.id,
        {invoice_settings: { default_payment_method: paymentMethods && paymentMethods.data && paymentMethods.data[0] && paymentMethods.data[0].id || null}},
      );
      Workspaces.update(
        { _id: ws._id},
        { $set:
          {
            stripe: customer,
            paymentMethods:
              (paymentMethods && paymentMethods.data && paymentMethods.data.length > 0 && paymentMethods.data)
              || null
          }
        }
      );

      // update residence record
      if(ws.residence.payment != null){
        const residenceUpdate = _.clone(ws.residence) || {};
        residenceUpdate.payment = null;
        Meteor.call('updateDeclaredResidence', ws._id, residenceUpdate);
      }

    }
  },
  cancelPaymentSetupIntent: async function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    if(wsId){
      const {ws, user} = await getWsUserCheck(wsId);
      if(ws.lastSetupIntent){
        // const intent =
        await stripe.setupIntents.cancel(
          ws.lastSetupIntent
        );
        Workspaces.update({_id: ws._id}, {$unset: {lastSetupIntent: null}});
        return true;
      }
    }
  },
  updateVATnumber: async function(wsId, VIESresponse){
    SimLog.path({wsId, VIESresponse});
    check(wsId, Match.DocumentId);
    check(VIESresponse, Match.OptionalOrNull(Match.ObjectIncluding({
      address: String,
      countryCode: String,
      name: String,
      requestDate: String,
      valid: true,
      vatNumber: String
    })));
      const {ws, user} = await getWsUserCheck(wsId);
      // update residence record
      const residenceUpdate = _.clone(ws.residence) || {};
      if(VIESresponse && VIESresponse.countryCode){
        residenceUpdate.vat = VIESresponse.countryCode;
      }else{
        residenceUpdate.vat = null;
      }
      if(residenceUpdate.vat != ws.residence.vat){
        Meteor.call('updateDeclaredResidence', ws._id, residenceUpdate);
      }

      // update VAT number
      // Workspaces.update({_id: ws._id}, {$set: {}});

      try{
        // delete previous tax Ids in any case
        const existingStripeTaxIds = (await stripe.customers.listTaxIds(ws.stripe.id)).data;
        for(let i = 0; i < existingStripeTaxIds.length; i++) {
          try{
            await stripe.customers.deleteTaxId(ws.stripe.id, existingStripeTaxIds[i].id);
          }catch(error){
            console.error("Deleting a tax ID in workspaces failed as Stripe says it does not exist. Catching error, ignoring and moving on...", JSON.stringify(existingStripeTaxIds[i]));
          }
        }

        if(VIESresponse && VIESresponse.vatNumber){ // if there is a new taxId, add it to the customer
          const taxId = await stripe.customers.createTaxId(
            ws.stripe.id,
            {type: 'eu_vat', value: VIESresponse.countryCode + VIESresponse.vatNumber}, // only eu_vat handled for now, Stripe allows au_abn, ch_vat, eu_vat, in_gst, mx_rfc, no_vat, nz_gst, za_vat so far
          );
        }

        const customer = await stripe.customers.update(ws.stripe.id, {
          tax_exempt: (VIESresponse && VIESresponse.vatNumber && VIESresponse.valid)?'reverse':(VATrates.getVATthresholdNotMet(ws.residence.inferred)? 'exempt':'none'),
        });
        Workspaces.update({_id: ws._id}, {$set: {stripe: customer, VAT: VIESresponse}});
      }catch(error){
        throwError(5070, {message: error.message, details: "stripeTaxId"});
      }

      // handled at customer level, not subscription, will appear on next invoice
      // if(!ws.newBilling){ // if there's no new billing waiting, apply change immediately
      //   Meteor.call("updateSubscriptionCustomer", wsId);
      // }
      return true;
  },
  updateDeclaredResidence: async function(wsId, residence){
    SimLog.path({wsId, residence});
    check(wsId, Match.DocumentId);
    check(residence, Match.ObjectIncluding({
      geoip: Match.OptionalOrNull(String), //done
      declared: Match.OptionalOrNull(String), //done
      declaredPrecision: Match.OptionalOrNull(String),
      declaredNumber: Match.OptionalOrNull(String),
      payment: Match.OptionalOrNull(String), // done
      phone: Match.OptionalOrNull(String), // not collecting yet
      billing: Match.OptionalOrNull(String),
    }));

    const {ws, user} = await getWsUserCheck(wsId);
    // console.log("residence", residence);

    residence.inferred = VATrates.getVATCountryFromResidence(residence) || null; // update or reset

    // try{
    //   const customer = address && await stripe.customers.update( // update address
    //     ws.stripe.id,
    //     {
    //       address: _.omit(address, 'name', 'countryCode'),
    //       name: address.name,
    //       preferred_locales: user.profile && user.profile.lang && [user.profile.lang] || undefined,
    //     }
    //   ) || await stripe.customers.update( // or remove
    //     ws.stripe.id,
    //     { address: null, name: user.profile.name, preferred_locales: user.profile && user.profile.lang && [user.profile.lang] || undefined }
    //   );
    //
    //   Workspaces.update({_id: ws._id}, {$set: {stripe: customer}});
    // }catch(error){
    //   throwError(5070, {message: error.message, details: "updateBillingAddress"});
    // }

    const customer = await stripe.customers.update(ws.stripe.id, {
      tax_exempt: (ws.VAT && ws.VAT.vatNumber && ws.VAT.valid)?'reverse':(VATrates.getVATthresholdNotMet(residence.inferred)? 'exempt':'none'),
    });

    //save
    Workspaces.update({_id: ws._id}, {$set: {residence, stripe: customer}});

    if(!ws.newBilling){ // if there's no new billing waiting, apply change immediately, Tax rate is handled in subscription
      Meteor.call("updateSubscriptionCustomer", wsId);
    }
    return true;
  },
  updateBillingAddress: async function(wsId, address){
    SimLog.path({wsId, address});
    check(wsId, Match.DocumentId);
    check(address, Match.OptionalOrNull(Match.ObjectIncluding({
      name: String,
      line1: String,
      line2: Match.OptionalOrNull(String),
      postal_code: Match.OptionalOrNull(String),
      city: String,
      state: Match.OptionalOrNull(String),
      country: String,
      countryCode: String,
    })));
    const {ws, user} = await getWsUserCheck(wsId);

    Workspaces.update({_id: ws._id}, {$set: {address}});

    // update residence record
    const residenceUpdate = _.clone(ws.residence) || {};
    if(address && address.countryCode){
      residenceUpdate.billing = address.countryCode;
    }else{
      residenceUpdate.billing = null;
    }
    if(residenceUpdate.billing != ws.residence.billing){
      Meteor.call('updateDeclaredResidence', ws._id, residenceUpdate);
    }

    try{
      const customer = address && await stripe.customers.update( // update address
        ws.stripe.id,
        {
          address: _.omit(address, 'name', 'countryCode'),
          name: address.name,
          preferred_locales: user.profile && user.profile.lang && [user.profile.lang] || undefined,
        }
      ) || await stripe.customers.update( // or remove
        ws.stripe.id,
        {
          address: null,
          name: user.profile.name,
          preferred_locales: user.profile && user.profile.lang && [user.profile.lang] || undefined
        }
      );

      Workspaces.update({_id: ws._id}, {$set: {stripe: customer}});
    }catch(error){
      throwError(5070, {message: error.message, details: "updateBillingAddress"});
    }
    return true;
  },
  getCouponDetails: async function(couponCode){
    SimLog.path({couponCode});
    check(couponCode, String);

    try{
      return await stripe.coupons.retrieve(couponCode);
    }catch(error){
      throwError(5070, {message: error.message, details: "getCouponDetails"});
    }
    return false;
  },
  applyCoupon: async function(wsId, coupon){
    SimLog.path({wsId, coupon});
    check(wsId, Match.DocumentId);
    check(coupon, Match.ObjectIncluding({
      id: String,
      object: "coupon",
      valid: true
    }));
    const {ws, user} = await getWsUserCheck(wsId);

    try{
      const customer = await stripe.customers.update(ws.stripe.id,{
        coupon: coupon.id,
      });

      Workspaces.update({_id: ws._id}, {$set: {stripe: customer}});
      return true;
    }catch(error){
      throwError(5070, {message: error.message, details: "applyCoupon"});
    }
  },
  updateSubscriptionCustomer: async function (wsId) {
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);
    let {ws, user} = await getWsUserCheck(wsId);
    let currencyChanged = false;

    // if the currency changes and value of plan is 0, then delete customer and re-create it
    if(ws.stripe && ws.stripe.currency && ws.newBilling && ws.stripe.currency != ws.newBilling.currency && Quotas.estimatedCost(ws.billing) == 0){
      Meteor.call("deleteStripeCustomer", wsId);
      await createStripeCustomer(wsId); // the creation of a new customer will set the new currency
      ws = Workspaces.findOne({_id: wsId});
      currencyChanged = true;
    }

    const newBilling =
      (!currencyChanged && ws.newBilling) // no change of currency, proceed with new billing
      || (currencyChanged && ws.newBilling && _.extend({}, ws.newBilling, Quotas.generateBaseValues({lang: ws.lang}))) // take all the values from newBilling, but with base values instead to only change the currency (that's why we don't use the default extended from generateBaseValues)
      || ws.billing;

    // RECENT TEST SESSION CODE
    const lang = (user.profile.lang || Locale.defaultLanguage).split('-');
    const subscriptionSettings = {
      // billing_thresholds: {amount_gte : 1000, /*10€/$/£*/ reset_billing_cycle_anchor: true},
      // collection_method: 'charge_automatically',
      // customer: ws.stripe.id, // only for creation, not accepted by udpate
      metadata: {
        wsId: ws._id,
        billUsr: ws.billUsr,
      },
      pending_invoice_item_interval: {interval: 'day',interval_count: 3}, // trigger billing every 3 days for items that are waiting
      // trial_period_days: 1,
      // payment_behavior: 'allow_incomplete', // default
    };

    if(newBilling.cancel){ // cancel now or at the end
      subscriptionSettings.cancel_at_period_end = true
      // delete subscriptionSettings.items;
    }else{
      subscriptionSettings.items = Quotas.plansQuantities(newBilling); // don't bother calculating if it's set to cancel
    }

    // is there something that makes us continue here ? (items or existing subscription to update)
    if((subscriptionSettings && subscriptionSettings.items) || (ws.stripe &&  ws.stripe.subscriptions.total_count > 0)){
      let sendThanksMail = false;

      // add tax
      subscriptionSettings.default_tax_rates = (ws.residence.inferred && VATrates.rates[ws.residence.inferred] && [ VATrates.rates[ws.residence.inferred].id ]) || [];

      // console.log("default tax rate", subscriptionSettings.default_tax_rates, ws.residence.inferred, VATrates.rates[ws.residence.inferred]);
      // console.log('subscriptionSettings', subscriptionSettings);
      // get every
      try{
        if(!ws.stripe.subscriptions || ws.stripe.subscriptions.total_count <= 0){ // new subscriber, create everything
          subscriptionSettings.customer = ws.stripe.id;
          if(subscriptionSettings.items && subscriptionSettings.items.length > 0){ //only if there is something to subscribe to
            console.log("stripeSub 1", subscriptionSettings);
            await stripe.subscriptions.create(subscriptionSettings);
            sendThanksMail = true;
          }
        }else{
          const processedSubItem = [];
          for (let i = 0; i < ws.stripe.subscriptions.data[0].items.data.length; i++) {
            let found = false;
            if(subscriptionSettings.items){
              for (let j = 0; j < subscriptionSettings.items.length; j++) {
                if(subscriptionSettings.items[j].plan == ws.stripe.subscriptions.data[0].items.data[i].plan.id){
                  found = true;
                  subscriptionSettings.items[j].id = ws.stripe.subscriptions.data[0].items.data[i].id;
                  processedSubItem.push(subscriptionSettings.items[j].id);
                  break;
                }
              }
            }
          }

          // cancel older plans when they don't match existing subscription_items (add items to subscriptionSettings for each plan and set to .deleted = true)
          if(processedSubItem.length > 0){ // some items left
            for (let i = 0; i < ws.stripe.subscriptions.data[0].items.data.length; i++) {
              const existingPlanItem = ws.stripe.subscriptions.data[0].items.data[i];
              if(!~processedSubItem.indexOf(ws.stripe.subscriptions.data[0].items.data[i].id)){
                console.log("cancel items", processedSubItem, ws.stripe.subscriptions.data[0].items.data[i].id);
                console.log("stripeSub 2");
                await stripe.subscriptionItems.del(ws.stripe.subscriptions.data[0].items.data[i].id);
              }
            }

            // delay is needed here as otherwise, no chance to update bill and give it a number
            // const in3hours = Math.ceil(new Date().valueOf()/1000)+10800; // 10800 seconds is 3 hours later;
            subscriptionSettings.billing_cycle_anchor = 'now'; //in3hours; // trigger billing on changes in 3 hours, rather than catching up on the next bill that may be really far away
            subscriptionSettings.trial_end = 'now'; //in3hours; // offer that 3 hours to avoid micro-proration

            console.log("stripeSub 3");
            await stripe.subscriptions.update( ws.stripe.subscriptions.data[0].id, subscriptionSettings);
          }else{ //no items left
            console.log("stripeSub 4");
            await stripe.subscriptions.del(ws.stripe.subscriptions.data[0].id, { prorate: true });
            subscriptionSettings.customer = ws.stripe.id;
            console.log("stripeSub 5");
            await stripe.subscriptions.create(subscriptionSettings);
          }

        }
      }catch(error){
        throwError(5070, {message: error.message, details: "updateSubscriptionCustomer"});
      }
      await updateLocalCustomerRecord(ws._id);

      if(newBilling){ // if things actually changed at the billing level, update billing structure
        const now = (new Date()).toISOString();
        const newWorkspaceSettings = {
          $set: {
            "billing.objectquota": newBilling.objectquota,
            "billing.filesquota": newBilling.filesquota,
            "billing.userquota": newBilling.userquota,
            "billing.currency": newBilling.currency,
            "billing.frequency": newBilling.frequency,
            mod: now,
            modby: Meteor.userId(),
          },
        };
        if(!currencyChanged) newWorkspaceSettings["$unset"] = {newBilling: null};
        Workspaces.update({_id: ws._id}, newWorkspaceSettings);

        if(Meteor.isServer && sendThanksMail === true){
          Mailer.adminSendMail("apprecationEmailNewPayingCustomer", { userId: Meteor.userId() });
        }
      }

    }

  },
});




// UPDATES BASICS WORKSPACE MANUALLY AS ADMIN
// const ws = Workspaces.findOne("LttPdSyztjgxrMpvX");
// Workspaces.update({_id: ws._id},
//   {
//     $set: {
//       "billing.objectquota": ws.newBilling.objectquota,
//       "billing.filesquota": ws.newBilling.filesquota,
//       "billing.userquota": ws.newBilling.userquota,
//       "billing.currency": ws.newBilling.currency,
//       "billing.frequency": ws.newBilling.frequency,
//       mod: (new Date()).toISOString(),
//       modby: Meteor.userId(),
//     },
//     "$unset": {newBilling: null}
//   }
// );










// processPaymentCard: async function(wsId){
//   SimLog.path({wsId});
//   check(wsId, Match.DocumentId);
//   if(wsId){
//     const {ws, user} = await getWsUserCheck(wsId);
//
//     const intent = await stripe.setupIntents.create({
//       customer: ws.stripe.id,
//       payment_method_types: ['card', 'sepa'], //enable sepa when we can
//       // usage: 'off_session', // default
//
//       // description: '', // description presented to the user
//
//       // confirm: true, // only for confirming, not for existing
//       // return_url: Meteor.absoluteUrl() + 'user/billing',
//       //payment_method: this.stripe.sources.data[0].id, // to edit card details?
//     }); //intent: 'off_session' by default
//     return intent.client_secret;
//   }
// },
// createCheckoutSession: async function(wsId, returnURL, errorURL){
//   SimLog.path({wsId});
//   check(wsId, Match.DocumentId);
//   check(returnURL, Match.OptionalOrNull(String));
//   check(errorURL, Match.OptionalOrNull(String));
//   if(wsId){
//     const {ws, user} = await getWsUserCheck(wsId);
//
//     const lang = (user.profile.lang || Locale.defaultLanguage).split('-');
//
//     try{
//       const billing  = ws.newBilling || ws.billing;
//       if(billing){
//         const sessionSetting = {
//           payment_method_types: ['card'],
//           success_url: returnURL || Meteor.absoluteUrl() + 'user/billing?paystate=success',
//           cancel_url: errorURL || returnURL || Meteor.absoluteUrl() + 'user/billing?paystate=cancelled',
//           billing_address_collection: 'auto',
//           client_reference_id: ws._id, // to reconcile the session in webhook
//           locale: (!!~stripeAllowedLang.indexOf(lang) && lang) || 'auto',
//           subscription_data: {
//             items: Quotas.plansQuantities(billing),
//             metadata: {
//               wsId: ws._id,
//               billUsr: ws.billUsr,
//             },
//             // trial_period_days: 1,
//             payment_behavior: 'allow_incomplete',
//           }
//         };
//
//         if(ws.stripe.id) sessionSetting.customer = ws.stripe.id;
//         else { sessionSetting.customer_email = user && user.emails && user.emails[0] && user.emails[0].address };
//         console.log('sessionSetting', sessionSetting);
//         const session = await stripe.checkout.sessions.create(sessionSetting);
//         return session.id;
//       }
//     }catch(error){
//       throwError(5070, {message: error.message, details: 'createCheckoutSession'});
//     }
//   }
// },
// updatePaymentMean: async function(wsId, paymentMethodId){
//   SimLog.path({wsId, paymentMethodId});
//   check(wsId, Match.DocumentId);
//   check(paymentMethodId, String);
//
//   const {ws, user} = await getWsUserCheck(wsId);
//   try{
//     // var customer = await stripe.customers.update(ws.stripe.id,{
//     //   source: paymentMethodId,
//     // });
//     const paymentMethod = await stripe.paymentMethods.attach(
//       paymentMethodId, { customer: ws.stripe.id }
//     );
//
//     // Workspaces.update({_id: ws._id}, {$set: {stripe: customer}});
//   }catch(error){
//     throwError(5070, {message: error.message, details: "updatePaymentMean"});
//   }
// },
