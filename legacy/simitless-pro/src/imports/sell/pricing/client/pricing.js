import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { Quotas } from '/imports/tools/quotas/';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import delay from '/imports/tools/delay.js';
import presets from '/imports/sell/pricing/pricingPresets.js';
import '/imports/tools/client/templateImport/';
import '/imports/workspace/client/utils/editworkspacebilling.js';
import '/imports/style/roundedBtn.css';
import './pricing.html';


function getElementScrollPosition(element){ //from 0 to 1
  // console.log(element.scrollLeft, element.scrollWidth, element.clientWidth);
  return element.scrollLeft / (element.scrollWidth - element.clientWidth);
};

Template.pricing.onCreated(function(){
  if(!Router.getQueryParam('cy')){ // set default initial currency to display if none
    Router.setQueryParam({cy: CurrenciesConfig.defaultCurrency()})
  }
  if(!Router.getQueryParam('fq')){ // set default initial frequency to display if none
    Router.setQueryParam({fq: 12})
  }
});
// 
// Template.pricing.onRendered(function () {
//   this.autorun(() => {
//     const page = Router.getQueryParam('csk'); // refresh screen popover on page change
//     Meteor.setTimeout(()=>{
//       Meteor.defer(()=>{
//         $('[data-toggle="tooltip"]').tooltip();
//       });
//     },200);
//   });
// });

const filteredPresets = _.filter(presets.byOrgSize, p => p.showCard);
// console.log("presets", presets.byOrgSize, filteredPresets)

const PAGESIZE = 3;
Template.pricing.helpers({
  orgPresets: ()=>{
    const page = Number.parseInt(Router.getQueryParam('csk')) || 0;
    return filteredPresets.slice(page * PAGESIZE, (page + 1) * PAGESIZE);
  },
  maxPage: ()=>{
    return Math.ceil(filteredPresets.length/PAGESIZE)-1;
  },
  frequencyFromRoute: ()=>{
    return Quotas.ensureFrequency(Router.getQueryParam('fq'));
  },
  overrideCurrencyFrequency: (preset)=>{
    const instance = Template.instance();
    if(Router.getQueryParam('fq')){
      return _.extend({}, preset, {currency: CurrenciesConfig.ensureCurrency(Router.getQueryParam('cy')), frequency: Quotas.ensureFrequency(Router.getQueryParam('fq'))});
    }else{
      return _.extend({}, preset, {currency: CurrenciesConfig.ensureCurrency(Router.getQueryParam('cy'))});
    }
  },
});

Template.pricing.events({
  'click .event_biggerCustomers': function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    Router.setQueryParam({csk: (Number.parseInt(Router.getQueryParam('csk')) || 0) + 1});
  },
  'click .event_smallerCustomers': function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    Router.setQueryParam({csk: ((Number.parseInt(Router.getQueryParam('csk')) || Math.ceil(filteredPresets.length/PAGESIZE)) - 1) || null});
  },
  'click .event_showCustomersProfiles': function(event, template){
    stopEvent(event, template, this);
    if(Router.getQueryParam('tpl')){
      Router.setQueryParam({tpl: null});
    }
  },
  'click .event_showTemplatesProfiles': function(event, template){
    stopEvent(event, template, this);
    if(!Router.getQueryParam('tpl')){
      Router.setQueryParam({tpl: 1});
    }
  },
  'click .event_changeFrequency': function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    if(Router.getQueryParam('fq') == this.freq){
      Router.setQueryParam({fq: undefined});
    }else{
      Router.setQueryParam({fq: this.freq});
    }
  },
  'click .event_changeCurrency': function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    Router.setQueryParam({cy: this.currency.code});
  },
});
