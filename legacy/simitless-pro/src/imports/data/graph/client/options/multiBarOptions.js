import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { GraphSeries } from '/imports/database/collections/graphs.js';
import { GraphConfig } from '/imports/data/graph/graphConfig.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import noUiSlider from "nouislider";
import 'nouislider/distribute/nouislider.min.css';
import './multiBarOptions.html';

Template.multiBarNumbersOptTmp.onCreated(function () {
  this.groupSpacing = new ReactiveVar(Template.currentData().graph.specificOptions.groupSpacing);

  this.autorun(()=>{
    this.groupSpacing.set(Template.currentData().graph.specificOptions.groupSpacing);
  });
});

Template.multiBarNumbersOptTmp.helpers({
  groupSpacing() {
    return Template.instance().groupSpacing.get();
  },
  hasSeries(){
    return GraphSeries.find({ graphId: Template.currentData().graph._id }).count();
  },
  GraphSeries() {
    return GraphSeries.find({ graphId: Template.currentData().graph._id });
  }
});

Template.multiBarNumbersOptTmp.events({
  "click .event_setDefaultGroupSpacing"(event, template){
    stopEvent(event, template, this);
    const options = template.data.graph.specificOptions || {};

    if (!options.margin)
      options.groupSpacing = {};

    options.groupSpacing = GraphConfig.getGraphType(template.data.graph.graphType).options.groupSpacing;

    template.find(".event_groupSpacing").noUiSlider.set(options.groupSpacing);

    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "specificOptions", options, processErrorLoc(133));
  },
  "click .event_clipEdge"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.clipEdge = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(134));
  },
  "focus/blur/change/input .event_rotateLabels": throttleInput(function rotateLabels(event, template) {
    stopEvent(event, template, this);
    const options = template.data.graph.specificOptions || {};

    options.rotateLabels = event.currentTarget.value;
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "specificOptions", options, processErrorLoc(135));
  }, {focus: lockField, blur: unlockField}),
  "click .event_showControls"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.showControls = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(136));
  },
  "click .event_stacked"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.stacked = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(137));
  },
  "click .event_staggerLabels"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.staggerLabels = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(138));
  },
  "click .event_useInteractiveGuideline"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.useInteractiveGuideline = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(139));
  },
  "click .event_showXAxis"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.showXAxis = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(140));
  },
  "click .event_showYAxis"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.showYAxis = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(141));
  },
  "click .event_useColors"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.useColors = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(142));
  }
});

Template.multiBarNumbersOptTmp.onRendered(function () {
  const instance = Template.instance();
  let templateData = Template.currentData();
  const groupSpacingSlider = instance.find('.event_groupSpacing');

  // this.autorun(()=>{
  //   templateData = Template.currentData();
  // });

  noUiSlider.create(groupSpacingSlider, {
    start: 0.1,
    connect: [true, false],
    step: 1,
    orientation: "horizontal",
    tooltips: false,
    range: {
      min: 0,
      max: 1
    }
  });

  if (Template.currentData().graph.specificOptions.groupSpacing) {
    $(".event_groupSpacing")[0].noUiSlider.set(templateData.graph.specificOptions.groupSpacing);
  } else {

    const groupSpacing = GraphConfig.getGraphType("multiBarNumbers").options.groupSpacing;

    $(".event_groupSpacing")[0].noUiSlider.set(groupSpacing);
  }

  //noUiSlider group Spacing
  $(".event_groupSpacing")[0].noUiSlider.on("slide", (value)=>{
    this.groupSpacing.set(value[0]);
  });

  $(".event_groupSpacing")[0].noUiSlider.on("change", (value)=>{
    const options = templateData.graph.specificOptions || {};

    options.groupSpacing = value[0];
    Meteor.callWithLock("updateSetting", "graph", templateData.graph._id, "specificOptions", options, processErrorLoc(143));
  });
});
