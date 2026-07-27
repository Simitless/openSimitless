import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/app/client/appaccess.js';
import '/imports/components/client/loadingSentence.js';
import './dashList.html';
import './dashList.css';

//console.log("LOAD dashList.js");

Template.dashAppList.onCreated(function(){
  this.skip = new ReactiveVar(0);
  this.limit = new ReactiveVar(50);

  // subscribe to necessary things
  this.autorun(()=>{
    const context = Template.currentData();
    Meteor.subscribeTemplate(this, "dash.list", context.app._id, this.skip.get(), this.limit.get(), FilterTools.defaultSortFilter);
  });
});

Template.dashAppList.helpers({
  dashsFromApp: function(appId){
    return Dashboards.find({appId: appId});
  },
});

Template.dashAppList.events({
  'click .event_loadMoreDashboards': function(event, template){
    stopEvent(event, template, this);
    template.limit.inc(50);
  },
  'click .event_createDashboard': function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_createDashboard");
    const prevButtonContent = deactivatebutton(button);

    //insert a brand new data in the database, then go there
    Meteor.callWithLock("createDash", {appId: template.data.app._id, orgId: template.data.app.orgId}, (error, result) => { //parentId,typeid,field, newvalue = null
      processError(error,73);
      if (result && !error) {
        Router.go('/a/'+template.data.app.urlid+'/dashboard/'+result+"/edit");
      }else{
        reactivatebutton(button, prevButtonContent);
      }
    });
  }
});
