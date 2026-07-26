import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import Users from '/imports/tools/users.js';
import './verifiedUser.html';

Template.ensureVerifiedUser.events({
  'click .event_prefillEmail': function(event, template){
    Meteor.setTimeout(() => {
      const user = Meteor.user();
      if(user && user.emails && user.emails[0]){
        $("input#at-field-email").val(user.emails[0].address);
      }
    }, 1000);
  }
});
