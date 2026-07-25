import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import './slidePanel_template.html';

Template.slidePanel.onCreated(function(){
  slidePanel.slidePanelTemp = this;
});
Template.slidePanel.onRendered(function(){
  slidePanel.inserted = true;
});
Template.slidePanel.onDestroyed(function(){
  slidePanel.inserted = false;
});

Template.slidePanel.helpers({
  dynamicTemp: function() {
    return slidePanel.template();
  },
  dynamicData: function() {
    return slidePanel.data();
  },
  overlay: function() {
    return slidePanel.overlay();
  }
});
Template.slidePanel.events({
  'click .close-panel, click .slide-panel-overlay': function() {
    slidePanel.closePanel();
  }
});
