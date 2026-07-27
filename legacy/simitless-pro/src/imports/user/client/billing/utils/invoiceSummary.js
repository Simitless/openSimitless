import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Invoices } from '/imports/database/collections/invoices.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import './invoiceSummary.html';

Template.invoiceSummary.onCreated(function(){
  this.limit = new ReactiveVar(6);
  this.autorun(() => {
    this.subscription = this.subscribe('invoicesSummary', this.data.customerId, this.limit.get()); // subscribe to the posts document
  });
});

Template.invoiceSummary.helpers({
  getInvoices: function(customerId, limit){
    return Invoices.find({customer: customerId}, {sort: {created: -1}});
  },
});

Template.invoiceSummary.events({
  'click .event_loadMore': function(event, template){
    stopEvent(event, template, this);
    template.limit.inc(6);
  },
});
