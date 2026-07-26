import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';

import './migrationFormat.js';
import './migrationJoint.js';
// import './migrationTypeId.js'; // not working yet, types cannot be created or selected
import './migrationValuesMatchFalse.js';
import './migrationValuesMatchTrue.js';

import './migrationParams.html';

Template.migrationParams.events({
  'submit .event_updateFilters': function(event, template){
    stopEvent(event, template, this);
    const filters = {};
    if(event.target.format) filters.format = event.target.format.value;
    if(event.target.joint) filters.joint = event.target.joint.value;
    if(event.target.typeId) filters.typeId = event.target.typeId.value;
    if(event.target.valuesMatchFalse) filters.valuesMatchFalse = event.target.valuesMatchFalse.value.split('/n');
    if(event.target.valuesMatchTrue) filters.valuesMatchTrue = event.target.valuesMatchTrue.value.split('/n');
    template.data.update(filters);
  }
});
