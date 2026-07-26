import { Meteor } from 'meteor/meteor';

let stripe = null;
let elements = null;


export async function getStripe(){
  return stripe || await new Promise((resolve, reject) => {
    $.getScript('https://js.stripe.com/v3/', (data, textStatus, jqxhr) => {
      if(textStatus == 'success'){
        stripe = Stripe(Meteor.settings.public.Stripe.publicKey);
        resolve(stripe);
      }else reject(new Error('Error loading Stripe', jqxhr, data));
    });
  });
};

export async function getStripeElements(locale){
  return elements || await new Promise((resolve, reject) => {
    try{
      getStripe().then((stripe)=>{
        elements = stripe.elements({ locale: locale || (window && window.Locale && window.Locale.defaultLanguage) || 'auto' });
        resolve(elements);
      });
    }catch(e){
      reject(new Error('Error loading Stripe Elements', e));
    }
  });
};
