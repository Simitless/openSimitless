import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import './dataSort.html';

//console.log("LOAD dataSort.js");

Template.dataSortAdd.helpers({
  isUsed: function(sort, typeId){
    if(sort){
      for(let i=0; i< sort.length; i++){
        if(sort[i][0] == typeId)
          return true;
      }
    }
    return false;
  }
});

Template.dataSortAdd.events({
  'click .event_addRemoveSort': function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show'); //$('.dropdown-menu.show') ??
    const newSort = template.data.search && template.data.search.sort || [];

    if(newSort.length == 1 && newSort[0].length == 2 && (newSort[0][0] == "mod" || newSort[0][0] == "score") && newSort[0][1] == -1){
      newSort.shift(); // remove first sort as it was default
    }

    // search and remove existing versions of this sort
    let addIt = true;
    for(let i = newSort.length - 1; i >= 0; i--) {
      if(newSort[i][0] === template.data._id) {
        newSort.splice(i, 1);
        addIt = false;
        break;
      }
    }

    // if it was not removed, the query was then to add it.
    if(addIt) newSort.push([template.data._id, template.data.dir]);
    template.data.search.update("sort", newSort);
  }
});


Template.dataSortItem.helpers({
  sortColumn: function(){
    return Template.currentData().sortItem[0];
  },
  orientationText: function(as, sortItem){
    return SystemFields.getFieldType(as).sort[(sortItem[1] == -1)? 1: 0];
  },
});

Template.dataSortItem.events({
  'click .event_toggleSort': function(event, template){
    stopEvent(event, template, this);
    const newSort = template.data.search && template.data.search.sort || [];
    for(let i = 0; i< newSort.length; i++){
      if(newSort[i][0] == template.data.sortItem[0]){
        newSort[i][1] = newSort[i][1] * -1;
        break;
      }
    }
    template.data.search.update("sort", newSort);
  },
  'click .event_removeSort': function(event, template){
    stopEvent(event, template, this);
    const newSort = template.data.search && template.data.search.sort || [];
    for(let i = 0; i< newSort.length; i++){
      if(newSort[i][0] == template.data.sortItem[0]){
        newSort.splice(i, 1);
        break;
      }
    }
    template.data.search.update("sort", newSort);
  }
});
