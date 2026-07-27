import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { AppViewsConfig } from '/imports/app/viewsSettings.js';
import './selectMainView.html';
import '/imports/style/imageEffects.css';

Template.selectMainView.helpers({
  isAvailableWithApp: function(app, view){
    return view.available && view.available(app) || !view.available;
  }
});

Template.selectMainViewItem.events({
  "click .event_selectView": function(event, template){
    stopEvent(event, template, this);
    if(!template.data.selectedView || template.data.view.code != template.data.selectedView.code){
      const viewSettings = {code: template.data.view.code};
      if(template.data.view.generateDefaultOption){
        _.extend(viewSettings, template.data.view.generateDefaultOption(template.data.app));
      }
      template.data.selectedView.update(viewSettings);
    }
  }
});
