import { Meteor } from 'meteor/meteor';
import { WebhooksLogsFunctions } from '/imports/admin/server/methodsWebhooksLogs.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Invoices } from '/imports/database/collections/invoices.js';

import stripe from '/imports/payments/server/stripe.js';

export const connectHooks = {
  getEvent: async function(request){
    if(
      (request.livemode && Meteor.isProduction)
      || (!request.livemode && Meteor.isTest)
      || (!request.livemode && Meteor.isDevelopment)
    ){
      //retrieve from Stripe to ensure autenticity
      if(request.id == "evt_00000000000000"){
        console.warn("test event, not confirming with Stripe server");
        return request;
      }else{
        try{
          return await stripe.events.retrieve(request.id, {stripe_account: request.user_id},);
        }catch(error){
          console.error("Error retrieving event", error.raw && error.raw.message, request && request.id, JSON.stringify(request));
          WebhooksLogsFunctions.logWebhookCall(request, error, {});
          throw new Meteor.Error('Cannot retrieve message object from Stripe', error.message, error);
          return;
        }
      }
    }
  },
  processEvent: async function(event){
    switch(event.type){
      // case "account.updated":  break;
      // case "application_fee.created": break;
      // case "application_fee.refunded": break;
      // case "application_fee.refund.updated": break;
      // case "balance.available": break;

      // case "customer.created": break;


      case "account.application.deauthorized":
        Workspaces.update({"stripe.id": event.user_id}, {$unset: {seller: null}} );
        return 'Seller record removed, Application is deauthorized';
        break;
      case "customer.deleted":
      case "customer.updated":
        try{
          ProductSub.update({"stripe.id": event.data.object.id}, {$set: {stripe: event.data.object}});
          return 'Product Substription updated';
        }catch(error){
          throw new Meteor.Error('Cannot update workspace database', error.message, error);
        }
        break;

      case "customer.discount.created":
      case "customer.discount.deleted":
      case "customer.discount.updated":
      case "customer.source.created":
      case "customer.source.deleted":
      case "customer.source.updated":
      case "customer.subscription.created":
      case "customer.subscription.deleted":
      case "customer.subscription.trial_will_end":
      case "customer.subscription.updated":
        try{
          var sub = ProductSub.findOne({"stripe.id": event.data.object.customer}, {fields: {_id: 1}});
          if(sub){
            Meteor.call("updateProductLocalCustomerRecord", sub._id);
            return 'Customer Product subscription updated';
          }
        }catch(error){
          throw new Meteor.Error('Cannot update customer local record', error.message, error);
        }
        break;

        case "invoice.created":
        case "invoice.payment_failed":
        case "invoice.payment_succeeded":
        case "invoice.updated":
        case "invoice.finalized":
        case "invoice.marked_uncollectible":
        case "invoice.payment_action_required":
        case "invoice.sent":
        case "invoice.voided":
        case "invoice.deleted":
        try{
          const invoice = await stripe.invoices.retrieve(event.data.object.id);
          Invoices.upsert({id: event.data.object.id},{$set: invoice});
          return 'Connect invoice retrieved and upserted';
        }catch(error){
          throw new Meteor.Error('Cannot insert invoice', error.message, error);
        }
        break;

      case "invoiceitem.created":
      case "invoiceitem.deleted":
      case "invoiceitem.updated":
          try{
            if(event.data.object.invoice){
              const invoice = await stripe.invoices.retrieve(event.data.object.invoice);
              Invoices.upsert({id: event.data.object.invoice},{$set: invoice});
              return 'Connect invoice retrieved and upserted with all invoice items';
            }else{
              return 'Invoice Item does not have an invoice yet. Ignoring event, it will come through when the invoice is created';
            }
          }catch(error){
            throw new Meteor.Error('Cannot insert invoice item', error.message, error);
          }
        break;

      case "charge.captured":
      case "charge.failed":
      case "charge.refunded":
      case "charge.succeeded":
      case "charge.updated":
      case "charge.dispute.closed":
      case "charge.dispute.created":
      case "charge.dispute.funds_reinstated":
      case "charge.dispute.funds_withdrawn":
      case "charge.dispute.updated":
        try{
          var invoice = Invoices.findOne({ id : event.data.object.invoice, "charges.id" : event.data.object.id })
          if(invoice){
            Invoices.update(
              { _id : invoice._id, "charges.id" : event.data.object.id },
              { $set : { "charges.$" : event.data.object } }
            );
          }else{
            if(Invoices.findOne({ id : event.data.object.invoice})){
              Invoices.update(
                { id : event.data.object.invoice },
                { $push : { "charges" : event.data.object } }
              );
            }else{
              console.error('There is no invoice for this charge to record the details.', event.data.object.id, event.data.object.invoice);
            }
          }
          return 'Invoice updated with all charge details from Connect';
        }catch(error){
          throw new Meteor.Error('Cannot insert charge in invoice', error.message, error);
        }
        break;

      // case "plan.created": break;
      case "plan.deleted":
        try{
          Products.update({"stripe.id": event.data.object.id}, {$set: { "stripe.$": event.data.object }});
          Products.update({"stripe.id": event.data.object.id}, {$set: {"stripe.$.deleted": (new Date()).toISOString() }});
          return 'Product updated with all details from Connect';
        }catch(error){
          throw new Meteor.Error('Cannot delete product', error.message, error);
        }
        break;
      case "plan.updated":
        try{
          Products.update({"stripe.id": event.data.object.id}, {$set: { "stripe.$": event.data.object }});
          return 'Product updated with all details from Connect';
        }catch(error){
          throw new Meteor.Error('Cannot update product', error.message, error);
        }
        break;

        // default:
        //   throw new Meteor.Error('The event '+event.type+' is not handled through connect webhooks yet as the Simitless platform does not support it.');
        // break;
    }
  }
};
