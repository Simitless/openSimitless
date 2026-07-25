import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { GraphSeries } from '/imports/database/collections/graphs.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
// import 'bootstrap-colorpicker';
// import '../../../node_modules/bootstrap-colorpicker/dist/css/bootstap-colorpicker.min.css';
import './lineNumbersOptions.html';


Template.lineNumbersOptTmp.helpers({
  hasSeries() {
    return GraphSeries.find({ graphId: Template.currentData().graph._id }).count();
  },
  GraphSeries() {
    return GraphSeries.find({ graphId: Template.currentData().graph._id });
  }
});

Template.lineNumbersOptTmp.events({
  "click .event_clearHighlights"(event, template) {
    stopEvent(event, template, this);
    //const options = Template.currentData().graph.specificOptions || {};

    //options.clearHighlights = event.currentTarget.checked;
    //Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(118));
  },
  "click .event_clipEdge"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.clipEdge = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(119));
  },
  "focus/blur/change/input .event_clipRadius": throttleInput(function clipRadius(event, template) {
    stopEvent(event, template, this);
    const options = template.data.graph.specificOptions || {};

    options.clipRadius = event.currentTarget.value;
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "specificOptions", options, processErrorLoc(120));
  }, {focus: lockField, blur: unlockField}),
  "click .event_clipVoronoi"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.clipVoronoi = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(121));
  },
  "click .event_useVoronoi"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.useVoronoi = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(122));
  },
  "click .event_showVoronoi"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.showVoronoi = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(123));
  },
  "click .event_interactive"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.interactive = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(124));
  },
  "click .event_isArea"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.isArea = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(125));
  },
  "change .event_legendPosition"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.legendPosition = event.currentTarget.options[event.currentTarget.selectedIndex].value;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(126));
  },
  "click .event_useInteractiveGuideline"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.useInteractiveGuideline = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(127));
  },
  "click .event_showLabels"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.showLabels = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(128));
  },
  "click .event_showXAxis"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.showXAxis = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(129));
  },
  "click .event_showYAxis"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.showYAxis = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(130));
  },
  "click .event_useColors"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.useColors = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(131));
  },
});

//Template.colorGraphTmp.onCreated(function () {
//});

//Template.colorGraphTmp.onRendered(function () {
//  let templateData = Template.currentData();

//  this.autorun(() => {
//    templateData = Template.currentData();
//  });

//  $(`.event_colorPicker_${Template.currentData().graphSerie._id}`).colorpicker({
//    container: true,
//    inline: true,
//  });

//  $(`.event_colorPicker_${Template.currentData().graphSerie._id}`).colorpicker().on("changeColor", _.debounce(function (element) {
//    const options = templateData.graphSerie.options || {};

//    options.color = element.color.toHex();
//    Meteor.callWithLock("updateSetting", "graphseries", templateData.graphSerie._id, "options", options, processErrorLoc(132));
//  }, 125));
//});
