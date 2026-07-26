import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { Products, ProductsHistory, ProductSub } from '/imports/database/collections/products.js';
import { Prospects } from '/imports/database/collections/prospects.js';
import Users from '/imports/tools/users.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/app/client/appaccess.js';
import '/imports/security/client/noaccess.js';
import '/imports/components/client/loadingSentence.js';
import './prospects.html';

//console.log("LOAD prospects.js");

Template.prospectsLoader.onCreated(function(){
  Meteor.subscribeTemplate(this, "prospectsUrlId", Router.getParam("appUrlId"));
});

Template.prospectsLoader.helpers({
  loadProspects: function(appId) {
    return Prospects.find({appId: appId});
  },
});

Template.viewProspect.events({
  'click .event_deleteProspect': function(event, template){
    stopEvent(event, template, this);
    const prospect = template.data.prospect;
    new Confirmation({
      message: (prospect && prospect.name)? Locale.translate('prospects_remove_confirm', {prospect_name: prospect.name}): Locale.translate('prospects_remove_confirm_no_name'),
      title: Locale.translate('prospects_remove_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('prospects_remove_button'),
      success: false // whether the button should be green or red
    }, function (result) {
      if (result) {
        Meteor.callWithLock("removeProspect", prospect._id, processErrorLoc(279));
      }
    });
  }
});
