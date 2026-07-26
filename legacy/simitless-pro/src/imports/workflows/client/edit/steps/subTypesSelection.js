import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import './subTypesSelection.html';

//console.log("LOAD subTypesSelection.js");

Template.subTypesSelection.events({
  'change .event_toggleSelectSub': function(event, template){
    stopEvent(event, template, this);

    if(!(template.data.currentVal && template.data.currentVal.length > 0)){
      template.data.update([event.target.value]);
    }else{
      //clean up array in case the parents have changed
      let newVals = template.data.currentVal.filter(s => template.data.type.sub.indexOf(s) >= 0);

      if(!~template.data.currentVal.indexOf(event.target.value)){
        newVals.push(event.target.value)
        template.data.update(newVals);
      }else{
        newVals = newVals.filter(s => s != event.target.value);
        template.data.update(newVals);
      }
    }
  },
});
