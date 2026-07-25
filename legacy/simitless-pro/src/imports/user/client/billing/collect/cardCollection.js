import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import { Locale } from '/imports/locales/';
import Users from '/imports/tools/users.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import '/imports/components/client/loadingSentence.js';
import './cardCollection.html';
import './cardCollection.css';


Template.cardCollection.onCreated(async function () {
  this.error = new ReactiveVar(null);
});

Template.cardCollection.onRendered(function(){
  this.cardElement = this.data.elements.create('card');
  this.cardElement.mount('#card-element'); //{iconStyle: "solid"}

  this.cardElement.on('change', (event)=>{
    this.error.set((event.error && event.error.message) || '');
  });

  // this.paymentButton = this.elements.create('paymentRequestButton');
  // this.paymentButton.mount('#payment-element', {
  //   country: (workspace.residence && (workspace.residence.inferred || workspace.residence.declared || workspace.residence.geoip)) || 'FR',
  //   currency: (workspace.newBilling && workspace.newBilling.currency) || (workspace.billing && workspace.billing.currency) || 'eur',
  //   total: {
  //     amount: Quotas.estimatedCost(workspace.newBilling || workspace.billing),
  //     label: "Total",
  //     pending: true
  //   },
  //   requestPayerName: true,
  // });
});


Template.cardCollection.events({
  'submit .event_collectPayment': async function(event, template) {
    stopEvent(event, template, this);
    if(!template.error.get()){
      // const code = template.selectedCountry.get();
      // if(code){
      //   const newResidence = _.omit(template.data.workspace.residence, 'inferred') || {};
      //   newResidence.declared = code;
      //   if(template.precision.get() || newResidence.declaredPrecision) newResidence.declaredPrecision = template.precision.get();
      //   if(template.nonEU_VATnumber.get() || newResidence.declaredNumber) newResidence.declaredNumber = template.nonEU_VATnumber.get();
      //   Meteor.call('updateDeclaredResidence', template.data.workspace._id, newResidence);
      //   console.log("result", newResidence, {rate: VATrates.rates[code] && VATrates.rates[code].rate});
      // }
      const button = template.$("#card-button");
      const prevButtonContent = deactivatebutton(button);
      const cancelButton = $(".event_cancelPayment");
      const cancelButtonPreviousContent = deactivatebutton(cancelButton);

      const result = await template.data.stripe.handleCardSetup(
        template.data.setupIntentSecret,
        template.cardElement,
        {
           payment_method_data: {
             billing_details: {
               name: event.target['card-name'].value || undefined,
               email: Users.getEmail(Meteor.user()),
             }
           }
        }
      );
      if (result.error) {
        reactivatebutton(button, prevButtonContent);
        reactivatebutton(cancelButton, cancelButtonPreviousContent);
        if(result.error){
          template.error.set(
            result.error.message
            +((result.error.decline_code)?' ('+result.error.decline_code+')':'')
          );
        }
      } else {
        // save token and close form
        await template.data.action.updatePaymentMethod(result.setupIntent.payment_method);


        // const setupIntent = {
        //   "id": "seti_1FVkb1EpXrUBna4rVfB8C4ZX",
        //   "object": "setup_intent",
        //   "cancellation_reason": null,
        //   "client_secret": "seti_1FVkb1EpXrUBna4rVfB8C4ZX_secret_G1oDryPRBNpIH6zReQqUMqXkdbr0JGk",
        //   "created": 1571601707,
        //   "description": null,
        //   "last_setup_error": null,
        //   "livemode": false,
        //   "next_action": null,
        //   "payment_method": "pm_1FVkbAEpXrUBna4rM9XzOOlC",
        //   "payment_method_types": ["card"],
        //   "status": "succeeded",
        //   "usage": "off_session"
        // }
      }
    }
  },
});

Template.cardCollection.onDestroyed(function(){
  if(this.cardElement) this.cardElement.destroy();
  // if(this.paymentButton) this.paymentButton.destroy();
});
// console.log("sessionToken", sessionToken);
// try{
  //   const result = await stripe.redirectToCheckout({ sessionId: sessionToken });
  //
  //
  //   // If `redirectToCheckout` fails due to a browser or network
  //   // error, display the localized error message to your customer
  //   // using `result.error.message`.
  //   if(result.error){
    //     alert(result.error.message);
    //   }else{
      //     console.log("successful payment setup", result);
      //   }
      // }catch(exception){
        //   alert(exception.message);
        // }
