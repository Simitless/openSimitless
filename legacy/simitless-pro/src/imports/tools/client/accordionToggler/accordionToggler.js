import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import { Random } from 'meteor/random';
import './accordionToggler.html';
import './accordionToggler.css';

const globalAccordion = {};


Template.accordionToggler.onCreated(function(){
  this.item = this.data.itemId || Random.id(); // assigned ID to propagate through pages or random for uniqueness
  this.loadContent = new ReactiveVar(null);
  this.autorun(()=>{
    const context = Template.currentData();
    this.showContent = this.showContent || (context.id && globalAccordion[context.id]) || new ReactiveVar(null);
    if(context.id && !globalAccordion[context.id]){
      globalAccordion[context.id] = this.showContent;
    }
  });

  this.autorun(()=>{
    if(this.showContent.get() == this.item){ // load content immediately, unload content after it's hidden
      this.loadContent.set(this.item);
    }else{
      Meteor.setTimeout(()=>{
        this.loadContent.set(null);
      },this.data.showContentDelay || 500);
    }
  });
});


Template.accordionToggler.events({
  "click .event_toggleAccordion": function(event, template){
    stopEvent(event, template, this);
    template.showContent.toggleId(template.item);
  }
});
