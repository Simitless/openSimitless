import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import { Locale } from '/imports/locales/';
import Users from '/imports/tools/users.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import '/imports/components/client/loadingSentence.js';
import './ibanCollection.html';
import './cardCollection.css';

Template.ibanCollection.onCreated(async function () {
  this.error = new ReactiveVar(null);
  this.bankName = new ReactiveVar(null);
});

Template.ibanCollection.onRendered(function(){
  this.ibanElement = this.data.elements.create('iban', {
    supportedCountries: ['SEPA']
  });
  this.ibanElement.mount('#iban-element'); //{iconStyle: "solid"}

  this.ibanElement.on('change', (event)=>{
    console.log("iban change", event);
    this.error.set((event.error && event.error.message) || '');
    this.bankName.set(event.bankName || '');
  });
});


Template.ibanCollection.events({
  'submit .event_collectPaymentDetails': async function(event, template) {
    stopEvent(event, template, this);
    if(!template.error.get()){
      const button = template.$("#iban-button");
      const prevButtonContent = deactivatebutton(button);
      const cancelButton = $(".event_cancelPayment");
      const cancelButtonPreviousContent = deactivatebutton(cancelButton);
      // const code = template.selectedCountry.get();
      // if(code){
        //   const newResidence = _.omit(template.data.workspace.residence, 'inferred') || {};
        //   newResidence.declared = code;
        //   if(template.precision.get() || newResidence.declaredPrecision) newResidence.declaredPrecision = template.precision.get();
        //   if(template.nonEU_VATnumber.get() || newResidence.declaredNumber) newResidence.declaredNumber = template.nonEU_VATnumber.get();
        //   Meteor.call('updateDeclaredResidence', template.data.workspace._id, newResidence);
        //   console.log("result", newResidence, {rate: VATrates.rates[code] && VATrates.rates[code].rate});
        // }

        const result = await template.data.stripe.createSource(
          template.ibanElement,
          {
            type: 'sepa_debit',
            currency: 'eur',
            owner: {
              name: event.target['iban-name'].value || undefined,
              email: Users.getEmail(Meteor.user()),
            },
            mandate: {
              notification_method: 'email', // Automatically send a mandate notification email to the customer once the source is charged.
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
          // TODO attach source to setupINtent and return payment mean to server
          console.log('iban result', result);
          await template.data.action.updatePaymentMethod(result.source.id);
          // const source = {
            //   "id": "src_1FVkQAEpXrUBna4ruGLmEtbr",
            //   "object": "source",
            //   "amount": null,
            //   "client_secret": "src_client_secret_G1o2MPjblFlbHKAGwnFrhEYt",
            //   "created": 1571601034,
            //   "currency": "eur",
            //   "flow": "none",
            //   "livemode": false,
            //   "mandate": {
              //     "acceptance": {
                //       "date": null,
                //       "ip": null,
                //       "offline": null,
                //       "online": null,
                //       "status": "pending",
                //       "type": null,
                //       "user_agent": null
                //     },
                //     "amount": null,
                //     "currency": null,
                //     "interval": "variable",
                //     "notification_method": "email",
                //     "reference": "EJA29NL9KOZU8LJA",
                //     "url": "https://hooks.stripe.com/adapter/sepa_debit/file/src_1FVkQAEpXrUBna4ruGLmEtbr/src_client_secret_G1o2MPjblFlbHKAGwnFrhEYt"
                //   },
                //   "metadata": {},
                //   "owner": {
                  //     "address": null,
                  //     "email": "francois.fournier@simitless.com",
                  //     "name": "François Fournier",
                  //     "phone": null,
                  //     "verified_address": null,
                  //     "verified_email": null,
                  //     "verified_name": null,
                  //     "verified_phone": null
                  //   },
                  //   "sepa_debit": {
                    //     "last4": "3000",
                    //     "bank_code": "37040044",
                    //     "fingerprint": "GhZMoOqxc9lIMtcJ",
                    //     "country": "DE",
                    //     "mandate_reference": "EJA29NL9KOZU8LJA",
                    //     "mandate_url": "https://hooks.stripe.com/adapter/sepa_debit/file/src_1FVkQAEpXrUBna4ruGLmEtbr/src_client_secret_G1o2MPjblFlbHKAGwnFrhEYt",
                    //     "branch_code": null
                    //   },
                    //   "statement_descriptor": null,
                    //   "status": "chargeable",
                    //   "type": "sepa_debit",
                    //   "usage": "reusable"
                    // }
        }
    }
  },
});

Template.ibanCollection.onDestroyed(function(){
  console.log("destroy ibanCollection");
  if(this.ibanElement) this.ibanElement.destroy();
});
