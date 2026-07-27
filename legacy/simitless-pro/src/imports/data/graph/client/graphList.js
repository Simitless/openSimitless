import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Graphs } from '/imports/database/collections/graphs.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/app/client/appaccess.js';
import './graphList.css';
import './graphList.html';

//console.log("LOAD graphList.js");

Template.graphAppList.onCreated(function(){
  this.skip = new ReactiveVar(0);
  this.limit = new ReactiveVar(50);

  // subscribe to necessary things
  this.autorun(() => {
    const context = Template.currentData();
    this.graphListPublication = this.subscribe("graph.list", (context && context.appId)? context.appId: Router.getParam("appUrlId"), this.skip.get(), this.limit.get());
  });

});

Template.graphAppList.helpers({
  graphsFromApp: function(appId){
    return Graphs.find({appId: appId});
  },
  hasMoreGraphs: function(appId){
    return Graphs.find({appId: appId}).count() >= Template.instance().limit.get(); //TODO make that better, simplified version here. => pagination?
  },
  graphPublicationLoaded: function(){
    return Template.instance().graphListPublication.ready();
  }
});


Template.graphAppList.events({
  'click .event_loadMoreGraphs': function(event, template){
    stopEvent(event, template, this);
    template.limit.inc(50);
  },
  'click .event_createGraph': function(event, template){
    stopEvent(event, template, this);

    const button = template.$(".event_createGraph");
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("createGraph", {appId: this.app._id, orgId: this.app.orgId},
      (error,result) => {
        processError(error,94);
        if(!error){
          Router.go("/a/"+ this.app.urlid +"/graph/"+result+"/edit");
        }else{
          reactivatebutton(button, prevButtonContent);
        }
      }
    );
  }
});
