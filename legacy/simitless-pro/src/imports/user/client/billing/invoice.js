import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Quotas } from '/imports/tools/quotas/';
import { Invoices } from '/imports/database/collections/invoices.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import './invoice.html';

Template.invoice.onCreated(function(){
  this.subscribe('invoiceDetails', Router.getParam("invoiceId"));
});

Template.invoice.helpers({
  loadInvoice: function () {
    return Invoices.findOne({$or: [{id: Router.getParam("invoiceId")}, {_id: Router.getParam("invoiceId")}]});
  },
  processCost: function(){
    return this.plan.amount*this.quantity;
  },
});
