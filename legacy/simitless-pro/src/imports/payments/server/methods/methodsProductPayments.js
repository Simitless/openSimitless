import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SimLog } from '/imports/tools/simlog.js';
import { Quotas } from '/imports/tools/quotas/';
import { VATrates } from '/imports/tools/VATRates.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Mailer } from '/imports/emails/server/mailer.js';
import throwError from '/imports/tools/throwError.js';
import stripe from '/imports/payments/server/stripe.js';
import {check, Match} from '/imports/security/extendCheck.js';

 Meteor.methods({ //Meteor.call("createProductStripeCustomer", orgId);
  createProductStripeCustomer: async function (prodSubId) {
    SimLog.path({prodSubId});
    check(prodSubId, Match.DocumentId);

    const prodSub = ProductSub.findOne({_id: prodSubId});
    const user = Meteor.users.findOne({_id: prodSub.userId}, {fields: {emails: 1}});
    const ws = Workspaces.findOne({_id: prodSub.orgId}, {fields: {name:1, seller: 1}});

    if(prodSub && user && ws){
      //create customer
      try{
        const customer = await stripe.customers.create(
          {
            description: ws.name,
            email: user && user.emails && user.emails[0] && user.emails[0].address,
            // tax_percent: 0,
            metadata: {
              prodSubId: prodSub._id,
            },
          },
          {stripe_account: ws.seller.stripe_user_id}
        );

        ProductSub.update({_id: prodSub._id}, {$set: {stripe: customer}});
      }catch(error){
        throwError(5070, {message: error.message});
      }
      return true;
    }
    return false;
  },
  updateProductLocalCustomerRecord: async function(prodSubId){
    SimLog.path({prodSubId});
    check(prodSubId, Match.DocumentId);

    let prodSub = ProductSub.findOne({_id: prodSubId});

    if(!prodSub.stripe){
      Meteor.call("createProductStripeCustomer", prodSubId);
      prodSub = ProductSub.findOne({_id: prodSubId});
    }

    const ws =  Workspaces.findOne({_id: prodSub.orgId}, {fields: {name: 1, seller: 1}});

    if(prodSub && prodSub.stripe && prodSub.stripe.id && ws && ws.seller && ws.seller.stripe_user_id){
      try{
        const customer = await stripe.customers.retrieve(
          prodSub.stripe.id,
          {stripe_account: ws.seller.stripe_user_id}
        );
        ProductSub.update({_id: prodSub._id}, {$set: {stripe: customer}});
      }catch(error){
        throwError(5070, {message: error.message});
      }
      return true;
    }else{
      throwError(5072, {prodSub_id: prodSub._id, ws_name: ws.name});
    }
    return false;
  },
  // Permanently deletes a customer. It cannot be undone. Also **immediately** cancels any active subscriptions on the customer.
  deleteProductStripeCustomer: async function(prodSubId){
    SimLog.path({prodSubId});
    check(prodSubId, Match.DocumentId);

    const prodSub = ProductSub.findOne({_id: prodSubId});
    if(prodSub){
      const ws = Workspaces.findOne({_id: prodSub.orgId}, {fields: {seller: 1}});
      if(prodSub.stripe){
        try{
          const confirmation = await stripe.customers.del(
            prodSub.stripe.id,
            {stripe_account: ws.seller.stripe_user_id}
          );
          if(confirmation.deleted){
            ProductSub.update({_id: prodSub._id}, {$set: {"stripe.deleted": true} });
          }
        }catch(error){
          throwError(5070, {message: error.message});
        }
      }
      return true;
    }
    return false;
  },
  cancelProductSubscription: async function(prodSubId, immediate){
    SimLog.path({prodSubId, immediate});
    check(prodSubId, Match.DocumentId);
    check(immediate, Boolean);

    const prodSub = ProductSub.findOne({_id: prodSubId});
    if(prodSub){
      const ws = Workspaces.findOne({_id: prodSub.orgId}, {fields: {seller: 1}});
      if(prodSub.stripe){
        try{
          if((SystemRoles.hasRight(['rights', 'prospects'], 'app', prodSub.appId, Meteor.user(), 382))? at_period_end = !immediate : true){ // terminate at period's end unless an admin says so
            const subscription = await stripe.customers.cancelSubscription(
              prodSub.stripe.id,
              prodSub.stripe.subscriptions.data[0].id,
              {at_period_end: true},
              {stripe_account: ws.seller.stripe_user_id}
            );
            //FALSE ProductSub.update({_id: prodSub._id}, {$set: {stripe: subscription}});

          }else{ // terminate now and refund whatever time was not used straight away
            // const subscription = await stripe.customers.updateSubscription(
            //   prodSub.stripe.id,
            //   prodSub.stripe.subscriptions.data[0].id,
            //   {quantity: 0},
            //   {stripe_account: ws.seller.stripe_user_id}
            // );
            // // create invoice
            // const invoice = await stripe.invoices.create({
            //   customer: prodSub.stripe.id,
            //   tax_percent: subscription.tax_percent,
            // },{stripe_account: ws.seller.stripe_user_id});
            // // pay invoice
            // const paidInvoice = await stripe.invoices.pay(invoice.id);
            // Invoices.upsert({id: paidInvoice.id},{$set: paidInvoice});
            //
            // //refund prorata of application fee to owner is missing, exploring other option

            // cancel subscription
            const subscription = await stripe.customers.cancelSubscription(
              prodSub.stripe.id,
              prodSub.stripe.subscriptions.data[0].id,
              {at_period_end: false},
              {stripe_account: ws.seller.stripe_user_id}
            );
            //FALSE ProductSub.update({_id: prodSub._id}, {$set: {stripe: subscription}});

            // //find previous charge
            // const invoiceResult = await stripe.invoices.list({
            //   customer: subscription.customer,
            //   date: {gte: subscription.current_period_start}
            // });
            //
            // for(let k= 0; k < invoiceResult.data.length; k++){
            //   const invoice = invoiceResult.data[k];
            //   const in_start = moment(invoice.period_start*1000);
            //   const in_end = moment(invoice.period_end*1000);
            //   const now = moment();
            //
            //   if(now.isBetween(in_start,in_end){
            //     const chargeResult = await stripe.charges.list({
            //       created: {gte: invoice.date},
            //       customer: invoice.customer,
            //     });
            //
            //     for(let j= 0; j < chargeResult.data.length; j++){
            //       if(chargeResult.data[j].invoice == invoice.id && charge.paid && charge.status == succeeded){
            //         const charge = chargeResult.data[j];
            //         //TODO calculate prorata
            //
            //
            //         //TODO refund charge partially
            //
            //       }
            //     }
            //   }
            // }
          }
          Meteor.call("updateProductLocalCustomerRecord", prodSub._id);

        }catch(error){
          throwError(5070, {message: error.message});
        }
      }
      return true;
    }
    return false;
  },
  updateProductPaymentMean: async function(prodSubId, stripeTokenId){
    SimLog.path({prodSubId, stripeTokenId});
    check(prodSubId, Match.DocumentId);
    check(stripeTokenId, String);

    if(prodSubId){
      let prodSub = ProductSub.findOne({_id: prodSubId});

      if(!prodSub.stripe){
        Meteor.call("createProductStripeCustomer", prodSubId);
        prodSub = ProductSub.findOne({_id: prodSubId});
      }

      const ws = Workspaces.findOne({_id: prodSub.orgId}, {fields: {seller: 1}});

      try{
        const customer = await stripe.customers.update(
          prodSub.stripe.id,
          {source: stripeTokenId},
          {stripe_account: ws.seller.stripe_user_id}
        );
        ProductSub.update({_id: prodSub._id}, {$set: {stripe: customer}});
      }catch(error){
        throwError(5070, {message: error.message});
      }
      return true;
    }
    return false;
  },
  updateProductVATnumber: function(prodSubId, VIESresponse){
    SimLog.path({VIESresponse});
    check(prodSubId, Match.DocumentId);
    check(VIESresponse, Object);

    if(prodSubId){
      const prod = ProductSub.findOne({_id: prodSubId});
      if(prod){
        ProductSub.update({_id: prod._id}, {$set: {VAT: VIESresponse}});
        Meteor.call("updateSubscriptionProductCustomer", prodSubId);
        return true;
      }else{
        throwError(5081);
      }
    }
    return false;
  },
  updateSubscriptionProductCustomer: async function (prodSubId) {
    SimLog.path({prodSubId});
    check(prodSubId, Match.DocumentId);

    let prodSub = ProductSub.findOne({_id: prodSubId});

    if(!prodSub.stripe){
      Meteor.call("createProductStripeCustomer", prodSubId);
      prodSub = ProductSub.findOne({_id: prodSubId});
    }

    const ws = Workspaces.findOne({_id: prodSub.orgId}, {fields: {seller: 1}});

    const subPlan = prodSub.priceId;
    const currSub = prodSub.stripe && prodSub.stripe.subscriptions && (prodSub.stripe.subscriptions.total_count > 0) && _.find(prodSub.stripe.subscriptions.data, function(o){ return o.plan.id ==  subPlan; });

    //create plan
    const settings = {
      plan: subPlan,
      application_fee_percent: Quotas.resale.fee, // TODO also calculate that it's above min else set it manually.
      tax_percent: 0,
    }
    if(prodSub.residence && prodSub.residence.inferred && VATrates.hasVAT(prodSub.residence.inferred)){
      if(!(prodSub.VAT && prodSub.VAT.valid)){
        const VATrate = VATrates.getVATrate(prodSub.residence.inferred);
        if(VATrate) // only if we have one existing rate.
          settings.tax_percent = VATrate;
      }
    }

    let sendMailConfirm = false;

    try{
      if(currSub){
        await stripe.customers.updateSubscription(
          prodSub.stripe.id,
          currSub.id,
          settings,
          {stripe_account: ws.seller.stripe_user_id}
        );
      }else{
        await stripe.customers.createSubscription(
          prodSub.stripe.id,
          settings,
          {stripe_account: ws.seller.stripe_user_id}
        );
        sendMailConfirm = true;
      }
    }catch(error){
      throwError(5070, {message: error.message});
    }

    Meteor.call("updateProductLocalCustomerRecord", prodSub._id);

    if(Meteor.isServer && sendMailConfirm === true){
      prodSub = ProductSub.findOne({_id: prodSubId});
      const app = Applications.findOne({_id: prodSub.appId}, {fields: {urlid: 1, i18n: 1, lang: 1, langs: 1}});
      const subData = prodSub && prodSub.stripe && prodSub.stripe.subscriptions && prodSub.stripe.subscriptions.data && prodSub.stripe.subscriptions.data[0];

      Mailer.adminSendMail("subscribedToProduct", {
        userId: prodSub.userId,
        "product_name": subData.plan.name,
        "product_url": Meteor.absoluteUrl("a/"+app.urlid+"/product/"+prodSub.prodId),
        "app_name": Locale.field(app, 'name', app),
        "app_url": Meteor.absoluteUrl("a/"+app.urlid),
        "subscription_amount": new Intl.NumberFormat(Locale.currentUserLocale(), { style: 'currency', currency: subData.plan.currency.toUpperCase() }).format((subData.plan.amount/100) * (1 + ((subData.tax_percent/100) || 0))),
        "plan_interval": Locale.translate('recurrence_'+subData.plan.interval)
      });
    }

    return true;
  },
});
