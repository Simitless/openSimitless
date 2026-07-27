import { Meteor } from 'meteor/meteor';
import Users from '/imports/tools/users.js';
import './userProfileLink.html';

Template.userProfileLink.onCreated(function() {
  this.loadingPopup = new ReactiveVar(false);
  this.autorun(() => {
    if(Template.currentData().userId){
      this.subscribe("user.publicProfile", Template.currentData().userId);
    }
  });
});

Template.userProfileLink.events({
  "click .event_showProfile": async function(event, template){
    stopEvent(event, template, this);
    if(template.data.userId){
      template.loadingPopup.set(true);
      await import('/imports/user/client/user.js')
      const { Popups } = await import('/imports/tools/client/popups/');
      await Popups.template(Template.singleUserInfo, {data:{userId: template.data.userId}, width: 'medium'});
      template.loadingPopup.set(false);
    }
  },
});
