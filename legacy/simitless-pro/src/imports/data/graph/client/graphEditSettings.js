import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { GraphConfig } from '/imports/data/graph/graphConfig.js';
import Users from '/imports/tools/users.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './graphEditSettings.html';

Template.graphEditSettings.onCreated(function(){
  this.advancedOptions = new ReactiveVar(false);
});

Template.graphEditSettings.helpers({
  seriesFor: function (graphType) {
    const graphTypesParams = GraphConfig.getGraphType(graphType);
    if(graphTypesParams) return graphTypesParams.series;
  },
});

Template.graphEditSettings.events({
  "focus/blur/change/input .event_editGraphName": throttleInput(function editGraphName(event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "title", event.target.value, processErrorLoc(85));
  }, {focus: lockField, blur: unlockField}),
  'click .event_toggleAdvancedOptions': function(event, template){
    stopEvent(event, template, this);
    template.advancedOptions.toggle();
  }
});

Template.graphEditLabel.helpers({
  graphAxisName: function (axes, code) {
    if(axes){
      return axes[code];
    }else console.warn("graphAxisName no axes", axes, code);
  }
});

Template.graphEditLabel.events({
  'focus/blur/change/input .event_textAxis': throttleInput(function textAxis(event, template) {
    stopEvent(event, template, this);
    const axes = template.data.graph.axes;
    if (axes && axes[template.data.serie.code] != event.target.value) {
      axes[template.data.serie.code] = event.target.value;
      Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "axes", axes, processErrorLoc(86));
    }else if (!axes){
      Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "axes", {[template.data.serie.code]: event.target.value}, processErrorLoc(87));
    }
  }, {focus: lockField, blur: unlockField}),
});
