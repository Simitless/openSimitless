import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import './languageSelect.html';

Template.languageSelect.events({
  'click .event_selectLanguage': function (event, template) {
    stopEvent(event, template, this);

    const button = template.$(".event_selectLanguage");
    const prevButtonContent = deactivatebutton(button);
    if(this){
      Locale.setLanguage(this);
      template.data.close();
    }else{
      reactivatebutton(button, prevButtonContent);
    }
  }
});
