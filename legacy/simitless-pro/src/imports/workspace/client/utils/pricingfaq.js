import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import './pricingfaq.html';

Template.pricingfaq.onCreated(function(){
  this.showDetails1 = new ReactiveVar(false);
  this.showDetails2 = new ReactiveVar(false);
  this.showDetails3 = new ReactiveVar(false);
  this.showDetails4 = new ReactiveVar(false);
  this.showDetails5 = new ReactiveVar(false);
});

Template.pricingfaq.events({
  'click .event_toggleShowDetails1': function(event, template){
    stopEvent(event, template, this, true);
    template.showDetails1.toggle();
  },
  'click .event_toggleShowDetails2': function(event, template){
    stopEvent(event, template, this, true);
    template.showDetails2.toggle();
  },
  'click .event_toggleShowDetails3': function(event, template){
    stopEvent(event, template, this, true);
    template.showDetails3.toggle();
  },
  'click .event_toggleShowDetails4': function(event, template){
    stopEvent(event, template, this, true);
    template.showDetails4.toggle();
  },
  'click .event_toggleShowDetails5': function(event, template){
    stopEvent(event, template, this, true);
    template.showDetails5.toggle();
  },
});
