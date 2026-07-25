import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
// import { Applications } from '/imports/database/collections/applications .js'; // used but not loaded here.
import { loadChat, isChatLoaded } from '/imports/tools/client/loadchat.js';
import './loadChat.html';
import './loadChat.css';

//console.log("LOAD loadChat.js");

Template.loadChat.helpers({
  isChatLoaded: () => isChatLoaded.get(),
});

Template.loadChat.events({
  'click .event_loadChat': function(event, template){
    stopEvent(event, template, this);
    if(!isChatLoaded.get() || !Tawk_API){
      template.$('.event_loadChat').html('<i class="fas fa-spinner fa-pulse fa-lg"></i>')
      loadChat({toggleOpen: true});
    }else Tawk_API.toggle();
  }
});
