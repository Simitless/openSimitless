import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Router } from '/imports/router/';
import { Applications } from '/imports/database/collections/applications.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import '/imports/security/client/noaccess.js';
import '/imports/security/client/loginButton.js';
import '/imports/components/client/loadingSentence.js';
import './appeditaccess.html';

//console.log("LOAD appeditaccess.js");

Template.checkAppEditAccess.onCreated(function(){
  this.subscription =  new ReactiveVar(null);
  this.autorun(() => {
    if(Router.getParam("appUrlId")) {
      this.subscription.set(this.subscribe("app.edit", Router.getParam("appUrlId")));
    }else{
      this.subscription.set(null);
    }
  });
});
