import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import './dataGroup.html';

//console.log("LOAD dataGroup.js");

Template.dataGroupAdd.events({
  'click .event_addRemoveGroup': function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show'); //$('.dropdown-menu.show') ??
    let newGroup = template.data.search && template.data.search.group || [];
    const value = template.data._id;

    if (_.contains(newGroup, value)) {
      newGroup = _.without(newGroup, value);
    } else {
      newGroup.push(value);
    }

    template.data.search.update("group", newGroup);
  }
});
