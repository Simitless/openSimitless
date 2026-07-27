import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Router } from '/imports/router/';
import { Quotas } from '/imports/tools/quotas/';
import { sideScroll } from '/imports/tools/client/sideScroll.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import delay from '/imports/tools/delay.js';
import presets from '/imports/sell/pricing/pricingPresets.js';
import '/imports/tools/client/templateImport/';
import '/imports/workspace/client/utils/editworkspacebilling.js';
import '/imports/style/roundedBtn.css';
import './pricing.js';
import './simulator.html';


function getElementScrollPosition(element){ //from 0 to 1
  // console.log(element.scrollLeft, element.scrollWidth, element.clientWidth);
  return element.scrollLeft / (element.scrollWidth - element.clientWidth);
};

Template.simulator.onCreated(function(){
  this.overrideQuotas = new ReactiveVar({});
  this.customersProfilesCanScrollLeft = new ReactiveVar(false);
  this.customersProfilesCanScrollRight = new ReactiveVar(true);
  this.templatesProfilesCanScrollLeft = new ReactiveVar(false);
  this.templatesProfilesCanScrollRight = new ReactiveVar(true);
  this.estimate = new ReactiveVar({});
  this.lastSelectedTemplate = new ReactiveVar();

  this.refreshcustomersProfileScroll = _.debounce(() => {
    if(this.showCustomersProfiles.get()){
      const scrollPos = getElementScrollPosition(this.customersProfiles);
      // console.log("ScrollPosition", {element: this.customersProfiles}, scrollPos);
      this.customersProfilesCanScrollLeft.set(scrollPos != 0);
      this.customersProfilesCanScrollRight.set(scrollPos != 1);
    }
  }, 200);
  this.refreshtemplatesProfileScroll = _.debounce(() => {
    if(this.showTemplatesProfiles.get()){
      const scrollPos = getElementScrollPosition(this.templatesProfiles);
      // console.log("ScrollPosition", {element: this.customersProfiles}, scrollPos);
      this.templatesProfilesCanScrollLeft.set(scrollPos != 0);
      this.templatesProfilesCanScrollRight.set(scrollPos != 1);
    }
  }, 200);

  this.showCustomersProfiles = new ReactiveVar(true); // (Router.getQueryParam('size') && true) || false    // (!Router.getQueryParam('templates') && !Router.getQueryParam('quote')) && true || false
  this.showTemplatesProfiles = new ReactiveVar((Router.getQueryParam('templates') && true) || false);
  this.showPricingSelectors = new ReactiveVar(false);
});

Template.simulator.onRendered(function () {
  this.autorun(() => {
    if(this.showCustomersProfiles.get()){
      Meteor.defer(()=>{
        this.customersProfiles = this.find('#customersProfiles');
        this.customersProfiles.onscroll = this.refreshcustomersProfileScroll;
      });
    }
    if(this.showTemplatesProfiles.get()){
      Meteor.defer(()=>{
        this.templatesProfiles = this.find('#templatesProfiles');
        this.templatesProfiles.onscroll = this.refreshtemplatesProfileScroll;
        this.templatesProfiles.onchange = this.refreshtemplatesProfileScroll;
      });
    }
  });

  this.autorun(() => {
    const estimate = this.estimate.get()
    const objectquota = estimate.numTables * estimate.numColumns * estimate.numRecords;
    const filesquota = estimate.fileSize * 1048576 /*1MB*/ * estimate.numFiles;
    const userquota = estimate.numUsers;

    this.overrideQuotas.setInObject({objectquota, filesquota, userquota});
    this.lastSelectedTemplate.set(null);
  });
});

Template.simulator.helpers({
  orgPresets: ()=>{
    return presets.byOrgSize;
  },
});

Template.simulator.events({
  'click .event_setPreset': function(event, template){
    stopEvent(event, template, this);
    template.showPricingSelectors.set(true);
    template.lastSelectedTemplate.set(false);
    Meteor.defer(()=>{
      template.overrideQuotas.setInObject(_.pick(this, 'objectquota', 'filesquota', 'userquota', 'frequency', 'expUsers'));
    });
  },
  'click .event_scrollCustomersRight': function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    sideScroll(template.find('#customersProfiles'),'right', 10, 240, 10);
    template.refreshcustomersProfileScroll();
  },
  'click .event_scrollCustomersLeft': function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    sideScroll(template.find('#customersProfiles'),'left', 10, 240, 10);
    template.refreshcustomersProfileScroll();
  },
  'click .event_toggleShowCustomersProfiles': function(event, template){
    stopEvent(event, template, this);
    template.showCustomersProfiles.toggle();
    if(!template.showCustomersProfiles.get()){
      template.customersProfilesCanScrollLeft.set(false);
      template.customersProfilesCanScrollRight.set(true);
    }else{
      template.showTemplatesProfiles.set(false);
    }
  },
  'click .event_showOrg': async function(event, template){
    stopEvent(event, template, this);
    template.showCustomersProfiles.set(true);
    template.showTemplatesProfiles.set(false);
    template.customersProfilesCanScrollLeft.set(false);
    template.customersProfilesCanScrollRight.set(true);

    await delay(250);
    const button = $(".event_toggleShowCustomersProfiles");
    button.removeClass('btn-success').addClass('btn-outline-success');
    await delay(250);
    button.removeClass('btn-outline-success').addClass('btn-success');
    await delay(250);
    button.removeClass('btn-success').addClass('btn-outline-success');
    await delay(250);
    button.removeClass('btn-outline-success').addClass('btn-success');
  },
  'click .event_scrollTemplatesRight': function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    sideScroll(template.find('#templatesProfiles'),'right', 10, 240, 10);
    template.refreshtemplatesProfileScroll();
  },
  'click .event_scrollTemplatesLeft': function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    sideScroll(template.find('#templatesProfiles'),'left', 10, 240, 10);
    template.refreshtemplatesProfileScroll();
  },
  'click .event_toggleShowTemplatesProfiles': function(event, template){
    stopEvent(event, template, this);
    template.showTemplatesProfiles.toggle();
    if(!template.showTemplatesProfiles.get()){
      template.templatesProfilesCanScrollLeft.set(false);
      template.templatesProfilesCanScrollRight.set(true);
    }else{
      template.showCustomersProfiles.set(false);
    }
  },
  'click .event_showModels': async function(event, template){
    stopEvent(event, template, this);
    template.showTemplatesProfiles.set(true);
    template.showCustomersProfiles.set(false);
    template.templatesProfilesCanScrollLeft.set(false);
    template.templatesProfilesCanScrollRight.set(true);

    await delay(250);
    const button = $(".event_toggleShowTemplatesProfiles");
    button.removeClass('btn-info').addClass('btn-outline-info');
    await delay(250);
    button.removeClass('btn-outline-info').addClass('btn-info');
    await delay(250);
    button.removeClass('btn-info').addClass('btn-outline-info');
    await delay(250);
    button.removeClass('btn-outline-info').addClass('btn-info');
  },
  'click .event_showPricingSelectors': function(event, template){
    stopEvent(event, template, this);
    template.showPricingSelectors.toggle();
  },
  'click .event_generateEstimate': async function(event, template){
    stopEvent(event, template, this, /*noLog*/ true);
    const button = template.$(".event_generateEstimate");
    const prevButtonContent = deactivatebutton(button);
    await import('./estimator.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.estimator, {data: {
      estimate: template.estimate,
    }, width: 'small'}); //width: "small"

    template.showPricingSelectors.set(true);

    // reset other displays
    template.customersProfilesCanScrollLeft.set(false);
    template.customersProfilesCanScrollRight.set(true);
    template.templatesProfilesCanScrollLeft.set(false);
    template.templatesProfilesCanScrollRight.set(true);
    template.showCustomersProfiles.set(false);
    template.showTemplatesProfiles.set(false);

    reactivatebutton(button, prevButtonContent);
  },
});
