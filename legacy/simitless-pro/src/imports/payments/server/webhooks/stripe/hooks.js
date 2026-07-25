import { Meteor } from 'meteor/meteor';
import { LogError } from '/imports/admin/server/methodsErrorLog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Invoices } from '/imports/database/collections/invoices.js';

import stripe from '/imports/payments/server/stripe.js';
import {updateLocalCustomerRecord} from '/imports/payments/server/stripeWsTools.js';
import {processInvoice} from '/imports/payments/server/webhooks/stripe/invoiceProcessing.js';
// docs on events https://stripe.com/docs/api/events/types

export const stripeHooks = {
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
          return await stripe.events.retrieve(request.id);
        }catch(error){
          console.error("Error retrieving event", error.raw && error.raw.message, request.id, JSON.stringify(request));
          WebhooksLogsFunctions.logWebhookCall(request, error, {});
          throw new Meteor.Error('Cannot retrieve message object from Stripe', error.message, error);
          return;
        }
      }
    }
  },
  processEvent: async function(event){
    // console.log("stripe Webhooks", JSON.stringify(event));
    switch(event.type){
      case "customer.deleted":
        if(Workspaces.findOne({"stripe.id": event.data.object.id}, {fields: {_id: 1}})){
          try{
            Workspaces.update({_id: ws._id}, {$push: {oldStripe: event.data.object}, $unset: {stripe: null}});
            return 'Workspace customer updated in database';
          }catch(error){
            throw new Meteor.Error('Cannot update workspace database (1)',  error.message, error);
          }
        }else if(Workspaces.findOne({"oldStripe.id": event.data.object.id}, {fields: {_id: 1}})){
          try{
            Workspaces.update({"oldStripe.id": event.data.object.id}, {$set: {"oldStripe.$": event.data.object}});
            return 'Workspace customer updated old stripe record in database';
          }catch(error){
            throw new Meteor.Error('Cannot update workspace database (2)',  error.message, error);
          }
        }else{
          console.error('Cannot update workspace database, Workspace not found, probably deleted. (1)', event.data.object.id);
        }
        break;

      case "customer.updated":
        if(Workspaces.findOne({"stripe.id": event.data.object.id}, {fields: {_id: 1}})){
          try{
            Workspaces.update({"stripe.id": event.data.object.id}, {$set: {stripe: event.data.object}});
            return 'Workspace customer updated in database';
          }catch(error){
            throw new Meteor.Error('Cannot update workspace database (4)',  error.message, error);
          }
        }else if(Workspaces.findOne({"oldStripe.id": event.data.object.id}, {fields: {_id: 1}})){
          try{
            Workspaces.update({"oldStripe.id": event.data.object.id}, {$set: {"oldStripe.$": event.data.object}});
            return 'Workspace customer updated old stripe record in database';
          }catch(error){
            throw new Meteor.Error('Cannot update workspace database (5)',  error.message, error);
          }
        }else{
                    console.error('Cannot update workspace database, Workspace not found, probably deleted. (2)', event.data.object.id);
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
          var ws = Workspaces.findOne({"stripe.id": event.data.object.customer}, {fields: {_id: 1}});
          if(ws){
            await updateLocalCustomerRecord(ws._id);
            return 'Local customer record updated';
          }else{
            if(Meteor.isProduction)// only throw error for production as test and dev/localhost are prone to missing records
              throw Meteor.Error(404,"No workspace found in db corresponding to "+event.data.object.customer, event.data.object);
          }
        }catch(error){
          throw new Meteor.Error('Cannot update customer local record',  error.message, error);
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
        processInvoice(event.data.object.id);
        break;

      case "invoiceitem.created":
      case "invoiceitem.deleted":
      case "invoiceitem.updated":
        if(event.data.object.invoice){
          processInvoice(event.data.object.invoice);
        }else{
          return 'Invoice Item does not have an invoice yet. Ignoring it for now.';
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
          // update the carge in the invoice if ever it's already existing
          const invoice = Invoices.findOne({ id : event.data.object.invoice, "charges.id" : event.data.object.id })
          if(invoice){
            Invoices.update(
              { _id : invoice._id, "charges.id" : event.data.object.id },
              { $set : { "charges.$" : event.data.object } }
            );
          }else{
            // otherwise, attempt adding the charge in the invoice
            if(Invoices.findOne({ id : event.data.object.invoice})){
              Invoices.update(
                { id : event.data.object.invoice },
                { $push : { "charges" : event.data.object } }
              );
            }else{
              // well, the invoice does not exist yet. Ignore but log.
              // (seems to happend for each initial invoice. Charges are not used anywhere for now though.)
              // TODO why do we even record them? should we do something with it? Should we remove these events?
              console.error('There is no invoice for this charge to record the details.', event.data.object.id, event.data.object.invoice);
            }
          }
          return 'Charge recorded from Stripe';
        }catch(error){
          throw new Meteor.Error('Cannot insert charge in invoice', error.message, error);
        }
        break;

        // case "plan.created":
        // case "plan.deleted":
        // case "plan.updated":
        //
        // case "account.updated":
        // case "application_fee.created":
        // case "application_fee.refunded":
        // case "application_fee.refund.updated":
        // case "balance.available":
        //
        // case "customer.created":
        // default:
        //   throw new Meteor.Error('The event '+event.type+' is not handled through stripe webhooks yet as the Simitless platform does not support it.');
        // break;
    }
  }
};
