import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { Quotas } from '/imports/tools/quotas/';
import { Applications } from '/imports/database/collections/applications.js';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import './templatePricing.html';

//console.log("LOAD templatePricing.js");

const PAGE_SIZE = 3;
Template.templatePricing.onCreated(function(){
  this.autorun(()=>{
    Meteor.subscribeTemplate(this, "appmodels.preview", ((Number.parseInt(Router.getQueryParam('tsk')) || 0)+1)*PAGE_SIZE);
  });
});

// Template.templatePricing.onRendered(function () {
//   this.autorun(() => {
//     const page = Router.getQueryParam('tsk'); // refresh screen popover on page change
//     Meteor.setTimeout(()=>{
//       Meteor.defer(()=>{
//         $('[data-toggle="tooltip"]').tooltip();
//       });
//     },200);
//   });
// });


Template.templatePricing.helpers({
  getTemplateApps: ()=>{
    return Applications.find({
      model: true, modelQuota: {$exists: true}
    }, {
      skip: ((Number.parseInt(Router.getQueryParam('tsk')) || 0)) * PAGE_SIZE,
      sort: { modelUse: -1 }
    });
  },
  getTemplateAppsCount: ()=>{
    return Applications.find({
      model: true, modelQuota: {$exists: true}
    }).count();
  },
  currentCount: ()=>{
    return ((Number.parseInt(Router.getQueryParam('tsk')) || 0)+1)*PAGE_SIZE;
  },
  getModelEstimates: (appModel)=>{
    if(Router.getQueryParam('fq')){
      return Quotas.getModelEstimates(
        _.extend({}, appModel, {modelQuota: _.extend({}, appModel.modelQuota, {frequency: Quotas.ensureFrequency(Router.getQueryParam('fq'))})}),
        {currency: CurrenciesConfig.ensureCurrency(Router.getQueryParam('cy')), noExplain: true}
      );
    }else{
      return Quotas.getModelEstimates(appModel, {currency: CurrenciesConfig.ensureCurrency(Router.getQueryParam('cy')), noExplain: true});
    }
  },
});


Template.templatePricing.events({
  'click .event_previousModels': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({tsk: ((Number.parseInt(Router.getQueryParam('tsk')) || Math.ceil(filteredPresets.length/PAGESIZE)) - 1) || null});
  },
  'click .event_loadMoreModels': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({tsk: (Number.parseInt(Router.getQueryParam('tsk')) || 0) + 1});
  },
});
