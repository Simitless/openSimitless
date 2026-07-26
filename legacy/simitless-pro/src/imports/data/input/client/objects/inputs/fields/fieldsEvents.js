import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';

// define basic functions
export const FieldEvents = {  //import { FieldEvents } from '../fieldsEvents.js'
  updatdataFieldEventMap_fn: async function(event, template) {
    stopEvent(event, template, this);
    template.data.kickback && await template.data.kickback.update(event.target.value);
  },
  updateDefaultValueEventMap_fn: function(event, template) {
    stopEvent(event, template, this);
    const value = event.target.value;
    if (template.data.type.defVal != value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(171));
    }
  },
  updateSearchFieldEvents_fn: function(event, template) {
    stopEvent(event, template, this);
    const value = event.target.value;
    const filters = template.data.search.filter;

    let changed = false;
    for(let i = 0; i < filters.length; i++){
      if(filters[i].id == template.data.filterStep && filters[i].val != value){
        filters[i].val = value;
        changed = true;
      }
    }
    if(changed){
      template.data.search.update("filter", filters);
    }
  },
}
