import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { Template } from 'meteor/templating';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import { Workspaces } from '/imports/database/collections/workspaces .js';
import './noaccess.html';

//console.log("LOAD noaccess.js");

Template.noaccess.helpers({
  noaccessContextLog: function(){
    console.log("noaccessContextLog", this);
  },
});
//
// Template.noaccess.helpers({
//   'click .event_requestOrgAccess': function(event, template){
//     stopEvent(event, template, this);
//     console.log("TODO event_requestOrgAccess", this, template, event);
//     //Meteor.call("requestAccessAppSection",Meteor.userId(),processErrorLoc(224) //TODO once we have messaging on.
//   },
//   'click .event_requestAppAccess': function(event, template){
//     stopEvent(event, template, this);
//     console.log("TODO event_requestAppAccess", this, template, event);
//     //Meteor.call("requestAccessAppSection",Meteor.userId(),processErrorLoc(225));
//   },
//   'click .event_requestCurrentAppAccess': function(event, template){
//     stopEvent(event, template, this);
//     console.log("TODO event_requestCurrentAppAccess", this, template, event);
//     //Meteor.call("requestAccessAppSection",Meteor.userId(),processErrorLoc(226));
//   },
// });
