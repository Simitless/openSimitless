import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import './loginButton.html';

//console.log("LOAD loginButton.js");

Template.loginButton.onCreated(function(){
  console.log("login button", this.data.id);
});

Template.loginButton.events({
  'click .event_openLogin': function(event, template){
    stopEvent(event, template, this);
    const ws = !!template.data.state || Workspaces.findOne(); // no need to perform retreival here, it's not used after in this case
    Router.setQueryParam({
      ls: template.data.state
      || (ws && ws.newBilling && ws.newBilling.fromModel && !Accounts.isSignedUp())?'sign-up':'sign-in'
    });
  },
});
