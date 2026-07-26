import { Template } from 'meteor/templating';
import { Types } from '/imports/database/collections/types.js';
import '/imports/data/input/client/data.js';
import '/imports/components/client/loadingSentence.js';
import './editDataWorkflow.html';

//console.log("LOAD editDataWorkflow.js");

Template.editDataWorkflow.helpers({
  buildOverRideType: function(type, sub){
    if(type){
      if(sub && sub.length > 0) type.sub = sub;
      return type;
    }
  },
});
