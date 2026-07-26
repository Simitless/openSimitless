import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { VATrates } from '/imports/tools/VATRates.js';
import '/imports/tools/client/validationColors/validationColors.css';
import { getLocation } from '/imports/tools/geoip/client/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import './VATresidence.html';


Template.VATresidence.onCreated(async function(){
  this.selectedCountry = new ReactiveVar(null);
  this.precision = new ReactiveVar(null);
  this.nonEU_VATnumber = new ReactiveVar(null);

  if(this.data.workspace){
    if(!this.data.workspace.residence || !this.data.workspace.residence.geoip || !this.data.workspace.residence.declared){
      const location = await getLocation();
      if(location && location != 'Not Found'){
        // save geoip wherever that is, if not saved yet
        if(location && location.country_code && (!this.data.workspace.residence || !this.data.workspace.residence.geoip)){
          const newResidence = this.data.workspace.residence || {};
          newResidence.geoip = location && location.country_code;
          Meteor.call('updateDeclaredResidence', this.data.workspace._id, newResidence);
        }

        // pre-fill declaration in if no declaration yet
        if(!this.data.workspace.residence || !this.data.workspace.residence.declared){
          if(location in VATrates.rates){ // check it is in the list otherwise, set it as a precision on 'other'
            this.selectedCountry.set(location);
          }else{ // other and precision is not saved automantically in geoip
            this.selectedCountry.set('other');
            this.precision.set(location);
          }
        }
      }
    }

    if(this.data.workspace.residence && this.data.workspace.residence.declared){
      this.selectedCountry.set(this.data.workspace.residence.declared);
    }
    if(this.data.workspace.residence && this.data.workspace.residence.declaredPrecision){
      this.precision.set(this.data.workspace.residence.declaredPrecision);
    }
    if(this.data.workspace.residence && this.data.workspace.residence.declaredNumber){
      this.nonEU_VATnumber.set(this.data.workspace.residence.declaredNumber);
    }
  }
});


Template.VATresidence.events({
  'change .event_selectCountry': function(event, template){
    stopEvent(event, template, this);
    if(event.target.value != template.selectedCountry.get()){
      if(event.target.value != null){
        template.selectedCountry.set(event.target.value);
      }else{
        template.selectedCountry.set(null);
      }
      template.precision.set(null);
      template.nonEU_VATnumber.set(null);
    }
  },
  'input .event_declarePrecision': throttleInput(function(event, template){
    stopEvent(event, template, this);
    if(event.target.value != template.precision.get()){
      if(event.target.value != null){
        template.precision.set(event.target.value);
      }else{
        template.precision.set(null);
      }
    }
  }),
  'input .event_declareNONEUVAT': throttleInput(function (event, template) {
    stopEvent(event, template, this);
    if(event.target.value != template.nonEU_VATnumber.get()){
      if(event.target.value != null){
        template.nonEU_VATnumber.set(event.target.value);
      }else{
        template.nonEU_VATnumber.set(null);
      }
    }
  }),
  'submit .event_saveResidence': async function(event, template) {
    stopEvent(event, template, this);
    const code = template.selectedCountry.get();
    if(code){
      const newResidence = _.omit(template.data.workspace.residence, 'inferred') || {};
      newResidence.declared = code;
      if(template.precision.get() || newResidence.declaredPrecision) newResidence.declaredPrecision = template.precision.get();
      if(template.nonEU_VATnumber.get() || newResidence.declaredNumber) newResidence.declaredNumber = template.nonEU_VATnumber.get();
      Meteor.call('updateDeclaredResidence', template.data.workspace._id, newResidence);
      // console.log("result", newResidence, {rate: VATrates.rates[code] && VATrates.rates[code].rate});
    }
  },
});
