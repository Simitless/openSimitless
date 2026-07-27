import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import countries from 'i18n-iso-countries';
import './addressInput.html';


Template.addressInput.onCreated(async function(){
  this.countryKeys = new ReactiveVar(null);
  this.autorun(()=>{
    const lang = Locale.getBaseLanguage();
    if(lang == 'en'){
      countries.registerLocale(require('i18n-iso-countries/langs/en.json'));
    }else if(lang == 'fr'){
      countries.registerLocale(require('i18n-iso-countries/langs/fr.json'));
    }
    // console.log("countries", countries);
    this.countries = countries.getNames(lang);
    this.countryKeys.set(_.keys(this.countries));
  });
});

Template.addressInput.helpers({
  countryName: function(key){
    return Template.instance().countries[key];
    //countries.getName(key, Locale.getBaseLanguage());
  },
});

Template.addressInput.events({
  'submit .event_addressForm': function(event, template){
    stopEvent(event, template, this);
    template.data.action.saveAdressDetails({
      name: event.target.ba_name.value,
      line1: event.target.ba_line1.value,
      line2: event.target.ba_line2.value || undefined,
      postal_code: event.target.ba_postal_code.value || undefined,
      city: event.target.ba_city.value,
      state: event.target.ba_state.value || undefined,
      country: template.countries[event.target.ba_country.value],
      countryCode: event.target.ba_country.value,
    });
    template.data.close && template.data.close();
  },
});
Locale.getBaseLanguage()
