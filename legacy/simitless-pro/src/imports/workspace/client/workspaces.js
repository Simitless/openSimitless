import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { ProductSub } from '/imports/database/collections/products.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/security/client/checklogged.js';
import '/imports/tools/client/templateImport/';
import './workspacemain.js';
import './workspaces.html';
import './workspaces.css';
import '/imports/style/animate.css';

//console.log("LOAD workspaces.js");

Template.workspacemain.onCreated(function(){
	this.autorun(()=>{
		const wsUrlId = Router.getParam("wsUrlId"); // only for workspaces with urlid in the url. for direct access through existing workspaces, uses the subscription in the workspacemain template
		if(wsUrlId)
			this.subscription = this.subscribe("workspace.view", wsUrlId);
	});
});

Template.workspaces.helpers({
  hasUncompleteBilling: function(){
    const user = Meteor.user();
    return Accounts.isSignedUp() && user
      && user.emails && user.emails[0] && user.emails[0].verified
        && ( ProductSub.find({$or: [{billUsr: user._id}, {userId: user._id}, {newbillUsr: user._id}], cancel: {$ne: true}, stripe: {$exists: false}}).count() > 0
          || Workspaces.find({newBilling: {$exists: true}, billUsr: Meteor.userId()}).count() > 0);
  },
});

Template.workspaces.events({
  'submit .event_createNewWorkspace': function(event, template){
    stopEvent(event, template, this);

    // then create workspace
    Meteor.callWithLock("createWorkspace",event.target.createworkspacename.value, Locale.getLanguage(), function (error, wsId) {
      processError(error,361);
      if(wsId) {
        Router.go(`/w/${wsId}/`);
      }
    });
    event.target.reset();
  }
});
