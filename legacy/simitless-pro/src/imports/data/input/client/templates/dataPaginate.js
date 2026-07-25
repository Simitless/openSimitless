import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import rwindow from '/imports/tools/client/rwindow.js';
import Mousetrap from 'mousetrap';
import './dataColumns.js';
import './dataPaginate.html';

Template.dataNavigation.helpers({
  dataPage: function(filteredCount, search){
    const numPages = filteredCount / search.limit;
    let values = [];
    for(let i=0; i< numPages; i++){
      const currentPage = search.skip / search.limit;
      if( i == 1 || i == numPages-1 ||
          (currentPage < i+3 && currentPage > i-3) ||
          (currentPage < i+10 && currentPage > i-10 && i%5 ==0) ||
          (currentPage < i+30 && currentPage > i-30 && i%15 ==0) ||
          (currentPage < i+300 && currentPage > i-300 && i%150 ==0) ||
          (currentPage < i+3000 && currentPage > i-3000 && i%1500 ==0) ||
          (currentPage < i+30000 && currentPage > i-30000 && i%15000 ==0) ||
          (currentPage < i+300000 && currentPage > i-300000 && i%150000 ==0) ||
          (currentPage < i+3000000 && currentPage > i-3000000 && i%1500000 ==0)){
        values.push(i * search.limit);
      }
    }
    return values;
  },
});

Template.dataNavigation.events({
  'focus/blur/change/input .event_setPageSize': throttleInput(function setPageSize(event, template){
    stopEvent(event, template, this);
    let size = event.target.value;
    size = Math.max(FilterTools.DEFAULTPAGE.MIN, Math.min(FilterTools.DEFAULTPAGE.MAX, size));

    // if(size == FilterTools.DEFAULTPAGE.SIZE){
    //   template.data.search.update("limit", null);
    // }else{
      template.data.search.update("limit", size);
    // }
  }),
  'focus .event_setPageSize': function(event,template){
    stopEvent(event, template, this);
    template.$(event.target).select();
  }
});

Template.dataNavigationButton.onRendered(function() {
  // ['home']
  // ['up','pageup','left','shift+tab','backspace','esc','escape']
  // ['down','pagedown','right','tab','enter','return','space']
  // ['end']
  this.oldBind = this.data.keyBind;
  this.autorun(()=>{
    const context = Template.currentData();
    if(this.oldBind){
      Mousetrap.unbind(this.oldBind);
      this.oldBind = null;
    }
    if(context.keyBind){
      Mousetrap.bind(context.keyBind, (event)=>{
        context.search.update("skip", context.page);
      });
      this.oldBind = context.keyBind;
    }
  });
});

Template.dataNavigationButton.events({
  'click .event_goToPage': function(event, template){
    stopEvent(event, template, this);
    template.data.search.update("skip", template.data.page);
  },
});

Template.dataNavigationButton.onDestroyed(function() {
  if(this.oldBind){
    Mousetrap.unbind(this.oldBind);
  }
});
