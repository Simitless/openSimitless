import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import './openHistory.html';

Template.openHistory.events({
  'click .event_openHistory': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({
      history:
        template.data.collectionId
        +'.'+template.data.objectId
        +((template.data.fieldIds)? '.'+ (_.isArray(template.data.fieldIds)? template.data.fieldIds.join(','): template.data.fieldIds): '')
    });
  }
});
