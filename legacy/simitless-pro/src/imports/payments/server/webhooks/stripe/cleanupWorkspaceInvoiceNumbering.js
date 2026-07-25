import stripe from '/imports/payments/server/stripe.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';

// export async function cleanupWorkspaceInvoiceNumbering(workspace){
//   console.log("check need for invoice initial numbering cleanup in workspace", !!(workspace.stripe && workspace.stripe.invoice_settings && workspace.stripe.invoice_settings.custom_fields));
//   // let's remove the default one on the customer record if it has any, so it's not used next time
//   // there are already custom fields setup and the workspace says it should set them in the next invoice
//   if(workspace.stripe && workspace.stripe.invoice_settings && workspace.stripe.invoice_settings.custom_fields){
//     // let's remove it to maintain unique invoice numbers
//     //  but leave the default payment method in
//     const customer = await stripe.customers.update(
//       workspace.stripe.id,
//       {invoice_settings: {default_payment_method: workspace.stripe.invoice_settings.default_payment_method || null, custom_fields: null,}},
//     );
//
//     Workspaces.update(
//       {_id: workspace._id},
//       {
//         $unset: {lastSetupIntent: null},
//         $set: {stripe: customer}
//       }
//     );
//   }
// }
