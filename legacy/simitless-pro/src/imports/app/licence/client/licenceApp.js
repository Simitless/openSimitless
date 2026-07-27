import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Types } from '/imports/database/collections/types.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import DataLicences from '../licences.js';
import { Applications } from '/imports/database/collections/applications.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import { Workspaces } from '/imports/database/collections/workspaces.js';
import '/imports/app/client/appaccess.js';
import './licenceSnipet.js';
import './licenceApp.html';

//console.log("LOAD licenceApp.js");

Template.licence.helpers({
  licenceData: function(){
    if(Router.getParam("appUrlId")){
      const app = Applications.findFromUrlId(Router.getParam("appUrlId"));
      if(app){
        // const ws = Workspaces.findOne({_id: app.orgId});
        if(Router.getParam("typeId")){
          const type = Types.findOne({_id: Router.getParam("typeId")});
          if(type){
            return {
              app: app,
              type: type,
            }
          }
        }
        return {
          app: app,
        }
      }
    }
  },
  licences: function(){
    return DataLicences;
  }
});

Template.licence.events({
  'submit .event_changeAppLicence': function(event, template){
    stopEvent(event, template, this);
    const value = (event.target.licence.value && !!_.findWhere(DataLicences, {code: event.target.licence.value}))?event.target.licence.value:null;
    if(this.app.licence != value)
      Meteor.callWithLock("updateSetting", "application", this.app._id, "licence", value, processErrorLoc(55));
  },
  'submit .event_changeTypeLicence': function(event, template){
    stopEvent(event, template, this);
    const value = (event.target.licence.value && !!_.findWhere(DataLicences, {code: event.target.licence.value}))?event.target.licence.value:null;
    if(this.type.licence != value)
      Meteor.callWithLock("updateSetting", "type", this.type._id, "licence", value, processErrorLoc(56));
  },
});
