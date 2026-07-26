import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { scrollTo } from '/imports/tools/client/scroll.js';
import Users from '/imports/tools/users.js';
// import { Applications } from '/imports/database/collections/applications .js';
// import { Types } from '/imports/database/collections/types .js';
import slidePanel from '/imports/tools/client/slidePanel/';
import '/imports/components/client/loadingSentence.js';
import '/imports/components/client/cookieConsent.js';
import './header.js';
import './footer.js';
import '/imports/style/animate.css';
import './welcomeLayout.html';


Template.welcomeLayout.onCreated(function(){
	// Meteor.subscribeTemplate(this, "loggedUser.basics");
});

Template.welcomeLayout.events({
});
