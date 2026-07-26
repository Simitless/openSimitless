import { Template } from 'meteor/templating';
import './renderPopover.html';

Template.renderPopover.onRendered(function(){
  const template = this;
  Meteor.defer(()=>{
    template.popoverElement = this.$('[data-toggle="popover"]');
    template.popoverElement.popover();

    Meteor.setTimeout(()=>{
      template.popoverElement.popover('show');
    },500);
  });
});

Template.renderPopover.onDestroyed(function(){
  const template = this;
  template.popoverElement.popover('hide');
});
