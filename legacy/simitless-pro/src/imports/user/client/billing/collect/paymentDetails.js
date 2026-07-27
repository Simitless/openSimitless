import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import { getStripe, getStripeElements } from '/imports/payments/client/stripeLib.js';
import './cardCollection.js';
import './ibanCollection.js';
import './paymentDetails.html';


Template.paymentDetails.onCreated(async function(){
  this.activeTab = new ReactiveVar('card'); //'card'
  this.loading = new ReactiveVar(true);
  this.client_secret = new ReactiveVar(null);
  const baseLanguage = Locale.getBaseLanguage();
  this.stripe = await getStripe(baseLanguage);
  this.elements = await getStripeElements(baseLanguage);
  this.client_secret.set(await Meteor.callAsync("getPaymentSetupIntentSecret", this.data.workspace._id));
  this.loading.set(false);
});


Template.paymentDetails.helpers({
  availablepaymentMethods: function(workspace){
    // const billing = workspace.newBilling || workspace.billing;
    const method = ['card'] // 'payreq'
    // not supported yet
    if(billing.currency == 'eur') method.push('sepa');
    // if(billing.currency == 'usd') method.push('ach');
    return method;
  },
});

Template.paymentDetails.events({
  'click .event_goToTab': async function(event, template){
    stopEvent(event, template, this);
    template.activeTab.set(this);
  },
  'click #cancelPayment': async function(event, template){
    stopEvent(event, template, this);
    template.data.action.closeUpdate();
  },

});

Template.paymentDetails.onDestroyed(async function(){
  await this.data.action.closeUpdate();
});
