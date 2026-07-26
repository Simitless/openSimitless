import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import rwindow from '/imports/tools/client/rwindow.js';
import './dashMainView.html';
import '/imports/data/dash/client/'
import '/imports/data/graph/client/';

//console.log("LOAD dashMainView.js");

Template.dashMainView_options.onCreated(function(){
  this.dashListPublication = this.subscribe("dash.list", this.data.app._id, 0, 1000,FilterTools.defaultSortFilter); // get 1000 dashboards max
});

Template.dashMainView_options.helpers({
  dashboards: function(appId){
    return Dashboards.find({appId: appId});
  },
});

Template.dashMainView_options.events({
  "change .event_selectViewOption": function(event, template){
    stopEvent(event, template, this);
    if(template.data.view.dashId != event.target.value){
      const viewSettings = template.data.view;
      viewSettings.dashId = event.target.value;
      template.data.update(viewSettings);
    }
  }
});
