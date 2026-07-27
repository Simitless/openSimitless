import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Session } from 'meteor/session';
import { Router } from '/imports/router/';
import { Applications } from '/imports/database/collections/applications.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './modelWelcomeIntro.html';
import './modelSearchWizard.css';

import '/imports/components/client/filePreview.js';

let popupOpen = null;

const showInfoPopup = _.debounce(function(model){
  Meteor.defer(async ()=>{
    if(model && model._id){
      // if(renderedModelId != model._id){
        console.log("OPEN POPUP", popupOpen, model, Router.getQueryParam('info'), Template.modelWelcomeIntroPopup);
        // popupOpen && popupOpen.close(); popupOpen = null; // in case of reload, close old one first
        if(!popupOpen && Router.getQueryParam('info') == 'on'){
          const { Popups } = await import('/imports/tools/client/popups/');
          popupOpen = await Popups.template(Template.modelWelcomeIntroPopup,{
            data: ()=>{ return {model: Applications.findOne(model._id)}}, // function makes it reactive
            width: "medium",
            customClass: "blurredBackdrop noLine noBorder",
            buttons: {
              // skip: {
                //   label: Locale.translate('wiz_skip'),
                //   className: "btn-link",
                //   callback: ()=>{ popupOpen && popupOpen.close(); popupOpen = null; renderedModelId = null;}
                // },
                close: {
                  label: Locale.translate('wiz_lets_go'),
                  className: "btn-simitless-light",
                  callback: ()=>{ Router.setQueryParam({info: 'off'}); }
                },
              },
              close: ()=>{ Router.setQueryParam({info: 'off'}); }
            });
          }
          else if(Router.getQueryParam('info') == 'off'){
            popupOpen && popupOpen.close(); popupOpen = null;
            console.log("info=off but popup open ?", popupOpen);
          }
        }
      // }
  });
}, 1000);

// Session.get('appModelSearchString')
Template.modelWelcomeIntro.onCreated(function(){
  const template = this;
  Meteor.defer(async ()=>{
    template.autorun(function () {
      const context = Template.currentData();
      const status = Router.getQueryParam('info');
      if(status) showInfoPopup(context.model);
    });
    if(!Router.getQueryParam('edit') && !(Router.getQueryParam('info') == 'off')) Router.setQueryParam({info: 'on'});
  });
});


Template.modelWelcomeIntro.onDestroyed(function(){
  Router.setQueryParam({info: null});
  popupOpen && popupOpen.close(); popupOpen = null; renderedModelId = null;
});

Template.modelWelcomeIntro.events({
  'click .event_openInfoPopup': async function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({info: 'on'});
  },
});


Template.modelWelcomeIntroPopup.onCreated(function(){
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



Template.modelWelcomeIntroPopup.events({
  'click .event_changeLanguage': async function (event, template) {
    stopEvent(event, template, this);
    Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
    await import('/imports/components/client/languageSelect.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.languageSelect,{width: "medium"});
  },
  'click .event_closeIntro': function (event, template){
    stopEvent(event, template, this);
    template.data.close();
  }
});
