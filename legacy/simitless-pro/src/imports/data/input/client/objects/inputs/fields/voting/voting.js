import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './voting.html';
import '/imports/style/btn-not-decorated.css';

const votingHelpers = {
  voteStep: function(value, min,max){
    if(_.isNumber(min) && _.isNumber(max)){
      let result = new Array(max-min);
      for(let i = 0; i< result.length; i++){
        result[i] = {
          active: (value && value >= i+1)? true: false,
          val: i+1
        };
      }
      return  result;
    }
  }
};


Template.data_voting.helpers(votingHelpers);
Template.edit_voting.helpers(votingHelpers);

Template.edit_voting.events({
  "click .event_nullDefaultValue": function(event, template){
    stopEvent(event, template, this);
    if (template.data.type.defVal !== null) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(186));
    }
  }
});

Template.icon_voting.events({
  "click .event_dataValue": async function(event, template) {
    stopEvent(event, template, this);
    await template.data.kickback.update(template.data.val)
  },
  "click .event_typeDefaultValue": function(event, template) {
    stopEvent(event, template, this);
    const value = template.data.val;
    if (template.data.type.defVal !== value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(187));
    }
  },
  "click .event_searchValue": function(event, template) {
    stopEvent(event, template, this);
    const value = template.data.val;
    const filters = template.data.search.filter;
    for(let i = 0; i < filters.length; i++){
      if(filters[i].id == template.data.filterStep){
        filters[i].val = value;
      }
    }

    template.data.search.update("filter", filters);
  }
});
