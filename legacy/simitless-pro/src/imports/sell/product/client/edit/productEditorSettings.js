import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Types } from '/imports/database/collections/types.js';
import { Workflows } from '/imports/database/collections/workflows.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/security/client/userRights.js';
import '/imports/security/client/checklogged.js';
import '/imports/security/client/detailsRights.js';
import './productEditorSettings.html';
import '/imports/style/animate.css';

//console.log("LOAD productEditorSettings.js");

Template.productEditorSettings.helpers({
  appDashboards: function(app){
    return Dashboards.find({appId: app._id});
  },
  appWorkflows: function(app){
    return Workflows.find({appId: app._id});
  },
  userRightsGroup: function(objectType){
    return SystemRoles.subRightsGroupFromObjectType(objectType);
  }
});


function productItemHasRight(product, right, group){
  return product && product.roles && product.roles[group] && !!~product.roles[group].indexOf(right.code);
}

// Template.prodEditApp.helpers({productItemHasRight});
// Template.prodEditAppWorkflows.helpers({productItemHasRight});
// Template.prodEditAppDashboards.helpers({productItemHasRight});
// Template.prodEditAppDataTypes.helpers({productItemHasRight});


function toggleRight(event,template){
  stopEvent(event, template, this);
  const code = this.code;
  const object = template.data;
  const product = Template.parentData(1).product;

  SimLog.debug("toggleRight", code, product && product.roles && product.roles[object._id] && !!~product.roles[object._id].indexOf(code));
  if(product && product.roles && product.roles[object._id] && !!~product.roles[object._id].indexOf(code))
    Meteor.callWithLock("removeProductRole", product._id, code,  object._id, processErrorLoc(276));
  else
    Meteor.callWithLock("addProductRole", product._id, code, object._id, processErrorLoc(277));
}


// Template.prodEditApp.events({'click .event_toggleRight': toggleRight});
// Template.prodEditAppWorkflows.events({'click .event_toggleRight': toggleRight});
// Template.prodEditAppDashboards.events({'click .event_toggleRight': toggleRight});
// Template.prodEditAppDataTypes.events({'click .event_toggleRight': toggleRight});
