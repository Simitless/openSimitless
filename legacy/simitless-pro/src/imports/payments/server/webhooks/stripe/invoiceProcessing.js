import stripe from '/imports/payments/server/stripe.js';
// import {genCustomFields} from '/imports/payments/server/webhooks/stripe/genCustomFields.js';
// import {cleanupWorkspaceInvoiceNumbering} from '/imports/payments/server/webhooks/stripe/cleanupWorkspaceInvoiceNumbering.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';

export async function processInvoice(invoiceId){
  // create custom number before retrieving the updated invoice object
  try{
    let invoice = await stripe.invoices.retrieve(invoiceId);

    if(invoice && invoice.id){
      // console.log("INVOICE WEBHOOK", invoice);

      const workspace = Workspaces.findOne({"stripe.id": invoice.customer},{_id: 1});
      if(workspace){


        // if(!(invoice.custom_fields && invoice.custom_fields.length > 0)){
        //   try{
        //     const invoiceNum = generateNextInvoiceNumber();
        //     // console.log("numbering invoice", invoiceNum);
        //     if(invoiceNum){
        //       await stripe.invoices.update(invoiceId, {
        //         custom_fields: genCustomFields(invoiceNum)
        //       });
        //     }else throw new Error("No invoice number generated for "+ invoiceNum, {invoiceNum});
        //     // refresh record of invoice
        //     invoice = await stripe.invoices.retrieve(invoiceId);
        //   }catch(e){
        //     console.error("Error adding invoice number and date", e);
        //   }
        // }//else{
        //   // const inl = Invoices.findOne({id: invoice.id});
        //   // inl && inl.custom_fields &&
        // //}


        // save everything
        Invoices.upsert({id: invoiceId},{$set: invoice});

        // check cleanup of initial invoice number, if needed
        // await cleanupWorkspaceInvoiceNumbering(workspace);

        // reset peakUser usage for the period that has now been paid off.
        try{ // have an inner try to catch potential errors and not make stripe catch the error instead of us
          if(invoice.closed){
              Workspaces.update({_id: workspace._id},{$set:{ "billing.peakUsrs": 0}});
          }
        }catch(error){
          console.error("!!!!!  Stripe webhook error resetting workspace peak user tracking !!!!!", error, event);
          LogError.logError(null, null, error, event);  // log but don't throw anything, webhook should be acknowledged properly
        }
        return 'Invoice and items retrieved and upserted'+invoiceId;

      }else{
        return 'No workspace found matching this invoice customer ID :'+invoice.customer+'.';
      }
    }else{
      return 'No Invoice retrieved for '+invoiceId;
    }
  }catch(error){
    throw new Meteor.Error('Cannot insert invoice', error.message, error);
  }
}
