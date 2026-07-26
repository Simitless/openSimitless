import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Invoices } from '/imports/database/collections/invoices.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("invoicesSummary", function (customerId, limit) {
  SimLog.publish(this, {customerId, limit});
  check(customerId, String);
  check(limit, Match.Integer);

// TODO check user can read this information (either through workspace.stripe.id or throught product.stripe.id)

  return Invoices.find({
    customer: customerId
  },{
    sort: {created: -1},
    limit: limit,
    fields: {
      customer: 1,
      currency: 1,
      amount_due: 1,
      created: 1,
      closed: 1,
      forgiven: 1,
      paid: 1,
      _id: 1,
      id: 1,
      ref: 1,
      date: 1,
      period_start: 1,
      period_end: 1,
      receipt_number: 1,
      hosted_invoice_url: 1,
      invoice_pdf: 1,
      status: 1,
      custom_fields: 1,
    }
  });
});

Meteor.publish("invoiceDetails", function (invoiceId) {
  SimLog.publish(this, {invoiceId});
  check(invoiceId, String);
  var invoicesCursor = Invoices.find({$or: [{id: invoiceId}, {_id: invoiceId}]});
  var oneInvoice = invoicesCursor.fetch()[0];

  if(oneInvoice)
    return [invoicesCursor, Workspaces.find({"stripe.id": oneInvoice.customer})];
  else {
    return [];
  }
});
