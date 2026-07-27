import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Landings } from '/imports/database/collections/landings.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './graphEditUse.html';
import '/imports/style/imageEffects.css';

//console.log("LOAD graphEditUse.js");

Template.graphEditUse.helpers({
  appDashboards: function(appId){
    return Dashboards.find({appId: appId});
  },
  landingPageGraph: function(appId){
    const landing = Landings.findOne({appId: appId});
    return landing && landing.graph;
  }
});

Template.graphEditUse.events({
  "click .event_createDashboard": function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_createDashboard");
    const prevButtonContent = deactivatebutton(button);

    //insert a brand new data in the database, then go there
    Meteor.callWithLock("createDash", {appId: template.data.app._id, orgId: template.data.app.orgId }, async function (error, result) { //parentId,typeid,field, newvalue = null
      processError(error,88);
      if (result && !error) {
        Router.go('/a/'+template.data.app.urlid+'/dashboard/'+result+"/edit");
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success( Locale.translate('graph_created_toastr'), Locale.translate('graph_created_toastr_title'));
        Meteor.callWithLock("addSetting", "dashboard", result, "graphs", template.data.graph._id, function(error, result){
          processError(error,89);
          if(!error){
            toastr.success(Locale.translate('graph_added_toastr'), Locale.translate('graph_added_toastr_title'));
          }
        });
      }
      reactivatebutton(button, prevButtonContent);
    });
  },
  "click .event_toggleAddGraphToLanding": function(event, template){
    stopEvent(event, template, this);
    const landing = Landings.findOne({ appId: template.data.app._id });
    if(landing && landing.graph){
      Meteor.callWithLock("updateSetting","landing",  landing._id, "graph", null, processErrorLoc(90));
    }else{
      Meteor.callWithLock("updateSetting","landing",  landing._id, "graph", template.data.graph._id, processErrorLoc(91));
    }
  }
});


Template.graphEditPinDashboard.events({
  "click .event_addGraphToDash": function(event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("addSetting", "dashboard", template.data.dashboard._id, "graphs", template.data.graph._id, async function(error, result){
      processError(error,92);
      if(!error){
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success(Locale.translate('graph_added_toastr'), Locale.translate('graph_added_toastr_title'));
      }
    });
  },
});
