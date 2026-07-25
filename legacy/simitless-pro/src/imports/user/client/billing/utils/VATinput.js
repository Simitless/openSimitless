import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { VATrates } from '/imports/tools/VATRates.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './VATinput.html';

Template.VATinput.onCreated(function(){
  this.countryCode = new ReactiveVar(this.data.countryPreselection);
  this.VIESValidated = new ReactiveVar(null);
});

Template.VATinput.helpers({
  vatCountries: function(){
    return _.keys(VATrates.rates);
  }
});
// [
//   "AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU",/*"IS",*/"IE","IT","LV","LT","LU",
//   "MT","NL","NO","PL","PT","RO",/*"RS",*/"SK","SI","ES","SE",/*"CH",*/"GB"
// ];

Template.VATinput.events({
  'change .event_selectCountry': function(event, template){
    stopEvent(event, template, this);
    template.countryCode.set(event.target.value);
  },
  'submit .event_vatForm': function(event, template){
    stopEvent(event, template, this);
    const submitButton = template.$(event.target.submitButton);
    submitButton.html('<i class="fas fa-spinner fa-pulse"></i>');
    Meteor.callWithLock('validateVIES', event.target.countrySelectBox.value, // country
      s(event.target.vatNumber.value).camelize().toUpperCase().replaceAll(event.target.countrySelectBox.value,"").value(), // VAT number
      (error, result)=>{ // callback
        processError(error,303);
        // console.log("VIES response", error, result);
        if(result){
          template.VIESValidated.set(result);
        }else{
          template.VIESValidated.set(null);
        }
        if(result && result.valid){
          submitButton.html('<i class="far fa-check-circle fa-lg text-success"></i>');
        }else{
          submitButton.html('<i class="far fa-check-circle fa-lg text-danger"></i>');
        }
      }
    );
  },
  'click .event_applyVATNum': function(event, template){
    stopEvent(event, template, this);
    // console.log("applyVAT to ", event, template, template.VIESValidated.get());
    template.data.action.saveVATdetails(template.VIESValidated.get());
    template.data.close && template.data.close();
  }
});
