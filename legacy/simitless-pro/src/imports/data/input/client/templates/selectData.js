import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { formatDate } from '/imports/tools/client/formatDate.js';
import './selectData.html';
import Mousetrap from 'mousetrap';

Template.selectData.onCreated(function () {
  const template = this;
  Mousetrap.bind(['1','2','3','4','5','6','7','8','9'], (event)=>{
    const i = event.key-1;
    if(this.data.dataItems[i]){ // react only if there's a data item
      template.$('.target_dataItem'+i).addClass('active');
      template.data.select(this.data.dataItems[i]);
    }
  });
});

Template.selectData.events({
  'click .event_selectDataItem': function(event, template){
    stopEvent(event, template, this);
    console.log("EVENT", event);
    template.$(event.target.parent).addClass('active');
    template.data.select(this.data);
  }
});

Template.selectData.onDestroyed(function () {
  Mousetrap.unbind(['1','2','3','4','5','6','7','8','9']);
});
