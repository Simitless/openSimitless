import { Template } from 'meteor/templating';
import './tooltip.html';
import './tooltip.css';

Template.tooltip.onRendered(function(){
  Meteor.defer(()=>{
    this.$('[data-toggle="popover"]').popover();
  });
});

Template.tooltip.events({
  'click .event_tooltip': function(event, template){
    // event.stopImmediatePropagation();
    event.preventDefault();
    // event.stopPropagation();
    // stopEvent(event, template, this);
    // template.$('[data-toggle="popover"]').popover('show');

  }
});
