import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
// don't import it here. other parts of the platform will take care of importing it and will make it available to Blaze
// import { Types } from '/imports/database/collections/types .js';
// import { Applications } from '/imports/database/collections/applications .js';
// import { Workspaces } from '/imports/database/collections/workspaces .js';
import Users from '/imports/tools/users.js';
import slidePanel from '/imports/tools/client/slidePanel/';
import './footer.html';
import './footer.css';

//console.log("LOAD footer.js");

Template.footer.onCreated(function(){
  this.activateSharing = new ReactiveVar(false);
});

Template.footer.events({
  'click .event_changeLanguage': async function (event, template) {
    stopEvent(event, template, this);
    Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
    await import('/imports/components/client/languageSelect.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.languageSelect,{width: "medium"});
  },
  'click .event_openFeedback': function (event, template) {
    stopEvent(event, template, this);
    import('/imports/components/client/feedback.js').then(()=>{
      slidePanel.showPanel('feedbackform');
    });
  },
  'click .event_openHelp': function (event, template) {
    stopEvent(event, template, this);
    import('/imports/components/client/help.js').then(()=>{
      slidePanel.showPanel('helpArticles');
    });
  },
  // 'click .event_activateSharing': function (event, template) {
  //   stopEvent(event, template, this);
  //
  //   import('/imports/tools/client/social/').then(()=>{
  //     console.log("DONE: sharing loaded");
  //     template.activateSharing.toggle();
  //   });
  // }
});
