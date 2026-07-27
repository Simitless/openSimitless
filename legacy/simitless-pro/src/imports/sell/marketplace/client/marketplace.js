import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Products } from '/imports/database/collections/products.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { Applications } from '/imports/database/collections/applications.js';
import Users from '/imports/tools/users.js';
import '/imports/components/client/loadingSentence.js';
import slidePanel from '/imports/tools/client/slidePanel/';
import '/imports/components/client/cookieConsent.js';
import '/imports/components/client/spinner.js';
// import '/imports/tools/client/templateImport/';
import './marketplace.html';
import '/imports/style/tiled-wall.css';

//console.log("LOAD marketplace.js");

Template.marketplace.onCreated(function(){
  this.productsSub = this.subscribe("marketplace.products",0, 1000);
  this.landingsSub = this.subscribe("marketplace.landings", 0, 1000);
  this.openAppsSub = this.subscribe("marketplace.openapps", 0, 1000);
});

Template.marketplace.helpers({
  products: function(){
    return Products.find({avail: true});
  },
  landingPages: function(){
    return LandingsPublished.find();
  },
  openApps: function(){
    return Applications.find({open: true});
  },
});

Template.marketplace.events({
  'click .event_changeLanguage': async function (event, template) {
    stopEvent(event, template, this);
    Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
    await import('/imports/components/client/languageSelect.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.languageSelect,{width: "medium"});
  },
  'click .event_openLoginSignIn': function (event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({ls: 'sign-in'});
  },
  'click .event_openLoginSignUp': function (event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({ls: 'sign-up'});
  },
});
