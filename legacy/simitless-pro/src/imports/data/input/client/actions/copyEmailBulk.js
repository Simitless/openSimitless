import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import Users from '/imports/tools/users.js';
import copy from 'copy-to-clipboard';
import './copyEmailBulk.html';

Template.copyEmailBulk.onCreated(function(){
  this.confirmationMessage = new ReactiveVar("");
  this.copied = new ReactiveVar(false);
  this.separator = new ReactiveVar(" ; ");
});

Template.copyEmailBulk.helpers({
});

Template.copyEmailBulk.events({
  'click .event_copyEmails': function(event, template){
    stopEvent(event, template, this);
    const textarea = template.find('#emailsList');
    const value = textarea.value;
    const selectFrom = textarea.selectionStart;
    const selectTo = textarea.selectionEnd;
    const subVal = value.slice(selectFrom, selectTo);

    if(copy(subVal, {
        debug: Meteor.isDevelopment,
        message: 'Press #{key} to copy',
      })){
      template.copied.set(true);
      template.confirmationMessage.set(`<span class="text-success">${Locale.translate('data_bulk_confirm_email_copied', {num: subVal.split("@").length-1})} </span>`);
    }else{
      template.confirmationMessage.set(`<span class="text-danger">${Locale.translate('data_bulk_cannot_copy_email')}</span>`);
    }

    textarea.focus();
    textarea.setSelectionRange(selectFrom, selectTo);
  },
  'click .event_closePopup': function(event, template){
    stopEvent(event, template, this);
    template.data.close();
  }
});

Template.copyEmailBulk.onRendered(function(){
  Meteor.defer(()=>{
    this.$('[data-toggle="popover"]').popover();
    const textarea = this.find('#emailsList');
    textarea.focus();
    textarea.select();
  });
});
