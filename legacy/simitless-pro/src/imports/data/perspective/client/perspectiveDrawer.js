import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { SavedPerspectives } from '/imports/database/collections/perspectives.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/app/client/appaccess.js';
import '/imports/components/client/loadingSentence.js';
import '/imports/data/perspective/methodPerspectives.js'; // client methods for latency compensation
import '/imports/data/perspective/client/perspectivesManagement.js';
import slidePanel from '/imports/tools/client/slidePanel/';
import './perspectiveDrawer.html';
import './perspectiveEdit.js';

//console.log("LOAD perspectiveDrawer.js");

Template.perspectiveDrawer.onRendered(function () {
  this.$('.slide-panel').addClass('slide-in');
  // this.$('.slide-panel-overlay').addClass('slide-in');
});

Template.perspectiveDrawer.onCreated(function(){
  this.autorun(()=>{
    this.ownSubscription = this.subscribe("perspectives.typeId", this.data.type._id, null);
    this.publicSubscription = this.subscribe("perspectives.public", this.data.type._id, null);
  });
});

Template.perspectiveDrawer.helpers({
  currentPerspectiveEditId: ()=>{
    const params = Router.getQueryParam('edit').split('.');
    return (params && params.length > 1 && params[1]) || null;
  }
});

Template.perspectiveDrawer.events({
  'click .event_dismissEditDrawer': function(event, template){
    stopEvent(event, template, this);
    template.$('.slide-in').removeClass('slide-in');
    Meteor.setTimeout(()=>{
      Router.setQueryParam({edit: null});
    }, 150);
  },
  'click .event_expandEditDrawer': function(event, template){
    stopEvent(event, template, this);
    if(template.expanded){
      template.$('.slide-panel-fullscreen').removeClass('slide-panel-fullscreen');
      template.$('.event_expandEditDrawer').removeClass('active');
      template.expanded = false;
    }else{
      template.$('.slide-panel').addClass('slide-panel-fullscreen');
      template.$('.event_expandEditDrawer').addClass('active');
      template.expanded = true;
    }
  }
});
