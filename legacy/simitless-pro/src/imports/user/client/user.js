import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { formatDate } from '/imports/tools/client/formatDate.js';
import '/imports/security/client/checklogged.js';
import '/imports/tools/client/templateImport/';
import './utils/useractivity.js';
import './utils/userreferrer.js';
import './utils/usermain.js';
import './utils/userpreference.js';
import './utils/usersecurity.js';
import './user.html';

//console.log("LOAD user.js");

Template.user.helpers({
    routeParameters: function() {
      const user = Meteor.user();
      switch (Router.getRouteName()) {
          default:
          case 'user':                      return { user, tab: "main"};
          case 'usertabsecurity':           return { user, tab: "security"};
          case 'usertabsecurity.password':  return { user, tab: "security", section: "password"};
          case 'usertabsecurity.forgot':    return { user, tab: "security", section: "forgot"};
          case 'usertabsecurity.email':     return { user, tab: "security", section: "email"};
          case 'usertabsecurity.resend':    return { user, tab: "security", section: "resend"};
          case 'usertabsecurity.delete':    return { user, tab: "security", section: "delete"};
          case 'usertabsecurity.sessions':  return { user, tab: "security", section: "sessions"};
          case 'usertabbilling':            return { user, tab: "billing"};
          case 'usertabpreference':         return { user, tab: "preference"};
          case 'usertabactivity':           return { user, tab: "activity"};
          case 'usertabreferrer':           return { user, tab: "referrer"};
      }
    }
});
