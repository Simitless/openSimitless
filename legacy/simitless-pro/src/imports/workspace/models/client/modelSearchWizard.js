import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Session } from 'meteor/session';
import { Router } from '/imports/router/';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './modelSearchWizard.html';
import './modelSearchWizard.css';

let popupOpen;

async function openPopup(selectedCategories){
  const { Popups } = await import('/imports/tools/client/popups/');
  popupOpen = await Popups.template(Template.modelSearchWizardPopup,{
    data: {selectedCategories: selectedCategories},
    width: "small",
    customClass: "blurredBackdrop noCross noLine noBorder",
    buttons: {
      skip: {
        label: Locale.translate('wiz_skip'),
        className: "btn-link",
        callback: ()=>{ popupOpen && popupOpen.close(); popupOpen = null;}
      },
      main: {
        label: Locale.translate('wiz_lets_go'),
        className: "btn-simitless-light target_validateFormProfileModel",
        callback: ()=>{ popupOpen && popupOpen.close(); popupOpen = null;}
      },
    }
  });
}

// Session.get('appModelSearchString')
Template.modelSearchWizard.onCreated(function(){
  const template = this;
  popupOpen && popupOpen.close(); popupOpen = null;// in case of reload, close old one first
  Meteor.defer(()=>{
    if(Session.get('appModelSearchProfile')){
      Meteor.call("getJobsCategories", Locale.currentUserLocaleOrDefault(), (error, jobs)=>{
        if(!processError(error, 669) && jobs){
          template.data.selectedCategories.set(jobs[Session.get('appModelSearchProfile')] || []);
        }
      });
    }else if(!Router.getParam('appUrlId') && !Router.getQueryParam("preview")){  // don't open popup in the case an app template is open
       !popupOpen && openPopup(template.data.selectedCategories);
    }else{
      popupOpen && popupOpen.close();
    }
  });
});


Template.modelSearchWizard.onDestroyed(function(){
  popupOpen && popupOpen.close(); popupOpen = null;
});

Template.modelSearchWizard.events({
  'click .event_openWizard': async function(event, template){
    stopEvent(event, template, this);
    await openPopup(template.data.selectedCategories);
  },
});


Template.modelSearchWizardPopup.onCreated(function(){
  const template = this;
  template.jobs = new ReactiveVar([]);
  template.jobsCategories = new ReactiveVar({});

  template.autorun(() => {
    Meteor.call("getJobsCategories", Locale.currentUserLocaleOrDefault(), (error, jobs)=>{
      if(!processError(error, 668) && jobs){
        template.jobs.set(_.keys(jobs));
        template.jobsCategories.set(jobs);
      }
    });
  });
});

function focusNext(template){
  if(template && template.view && !template.view.isDestroyed){
    if(!Session.get('appModelSearchProfile')){
      template.$('.event_selectProfile').focus();
    }else if(!Session.get('appModelSearchString')){
      template.$('.event_searchNeedAppModel').focus();
    }else{
      $('.target_validateFormProfileModel').focus();
    }
  }
}

Template.modelSearchWizardPopup.onRendered(function () {
  const template = this;
  Meteor.setTimeout(()=>{
    focusNext(template);
  }, 1000);
});

Template.modelSearchWizardPopup.events({
  'change .event_selectProfile': function (event, template){
    stopEvent(event, template, this);
    Session.set('appModelSearchProfile', event.target.value);
    template.data.selectedCategories.set(template.jobsCategories.get()[event.target.value] || []);
    focusNext(template);
  },
  'blur/change/input .event_searchNeedAppModel': _.debounce(function (event, template){
    stopEvent(event, template, this);
    Session.set('appModelSearchString', parseOutHTML(event.target.value));
    focusNext(template);
  }, 3000),
  'submit .event_validateForm': function (event, template){
    stopEvent(event, template, this);
    template.data.close();
  }
});
