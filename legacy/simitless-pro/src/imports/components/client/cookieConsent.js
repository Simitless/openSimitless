import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Session } from 'meteor/session';
import './cookieConsent.html';
import './cookieConsent.css';

// const hideCookie = new ReactiveVar(false);

// Template.cookieConsent.onCreated(function(){
//
// });

// Template.cookieConsent.helpers({
// });

Template.cookieConsent.events({
  'dblclick .event_doubleClickhideTCAlert, click .event_hideTCAlert'(event, template) {
    stopEvent(event, template, this);
    Session.set('hideCookie', true);
  },
  'click #cookie-consent a'(event, template) {
    event.stopImmediatePropagation();
    event.stopPropagation();
    // don't prevent default
  },
});
