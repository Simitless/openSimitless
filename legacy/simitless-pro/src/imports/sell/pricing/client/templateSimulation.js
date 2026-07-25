import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Quotas } from '/imports/tools/quotas/';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { SimLog } from '/imports/tools/simlog.js';
import './templateSimulation.html';

//console.log("LOAD templateSimulation.js");

Template.templateSimulation.onCreated(function(){
  this.modelCount = new ReactiveVar(10);
  this.autorun(()=>{
    Meteor.subscribeTemplate(this, "appmodels.preview", this.modelCount.get());
  });
});


Template.templateSimulation.helpers({
  getTemplateApps: ()=>{
    return Applications.find({ model: true, modelQuota: {$exists: true} }, { sort: { modelUse: -1 }});
  }
});

Template.templateSimulation.events({
  'click .event_setPreset': function(event, template){
    stopEvent(event, template, this);
    if(this.datatypes){
      SimLog.findIn(this.datatypes);
      template.data.instance.showPricingSelectors.set(true);
      Meteor.defer(()=>{
        template.data.instance.lastSelectedTemplate.set(this);
        template.data.instance.overrideQuotas.setInObject(_.pick(Quotas.getModelEstimates(this), 'expUsers','filesquota','frequency','objectquota','userquota','frequency'));
      });
    }
  },
  'click .event_loadMoreModels': function(event, template){
    stopEvent(event, template, this);
    template.modelCount.inc(5);
    Meteor.setTimeout(()=>{
      template.data.instance.refreshtemplatesProfileScroll();
    }, 500);
  },
});
