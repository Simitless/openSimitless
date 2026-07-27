import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { GraphConfig } from '/imports/data/graph/graphConfig.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import noUiSlider from "nouislider";
import 'nouislider/distribute/nouislider.min.css';
import './pieOptions.html';

Template.pieOptTmp.onCreated(function () {
  //this.outer = new ReactiveVar(Template.currentData().graph.specificOptions.arcsRadius.outer);
  this.donutRatio = new ReactiveVar(Template.currentData().graph.specificOptions.donutRatio);

  this.autorun(()=>{
    //this.outer.set(Template.currentData().graph.specificOptions.arcsRadius.outer);
    this.donutRatio.set(Template.currentData().graph.specificOptions.donutRatio);
  });
});

Template.pieOptTmp.helpers({
  //outer() {
  //	return Template.instance().outer.get();
  //},
  donutRatio() {
    return Template.instance().donutRatio.get();
  }
});

Template.pieOptTmp.events({
  "click .event_setDefaultDonutRatio"(event, template){
    stopEvent(event, template, this);
    const options = template.data.graph.specificOptions || {};

    if (!options.margin)
      options.donutRatio = {};

    options.donutRatio = GraphConfig.getGraphType(template.data.graph.graphType).options.donutRatio;

    template.find(".event_donutRatio").noUiSlider.set(options.donutRatio);

    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "specificOptions", options, processErrorLoc(144));
  },
  "click .event_cornerRadius"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.cornerRadius = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(145));
  },
  "click .event_donut"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.donut = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(146));
  },
  "click .event_growOnHover"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.growOnHover = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(147));
  },
  "click .event_labelsOutside"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.labelsOutside = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(148));
  },
  "focus/blur/change/input .event_title": throttleInput(function setTitle(event, template) {
    stopEvent(event, template, this);
    const options = template.data.graph.specificOptions || {};

    options.title = event.currentTarget.value;
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "specificOptions", options, processErrorLoc(149));
  }, {focus: lockField, blur: unlockField}),
  "click .event_showLabels"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.showLabels = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(150));
  },
  "change .event_labelType"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.specificOptions || {};

    options.labelType = event.currentTarget.options[event.currentTarget.selectedIndex].value;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(151));
  }
});

Template.pieOptTmp.onRendered(function () {
  let templateData = Template.currentData();
  let sliders = this.findAll('.noUiSlider');


  // this.autorun(()=>{
  //   templateData = Template.currentData();
  // });

  $(".event_labelType").val(templateData.graph.specificOptions.labelType);

  for (let i = sliders.length, j = 0; j < i; j++) {
    noUiSlider.create(sliders[j], {
      start: 0,
      connect: [true, false],
      step: 0.01,
      orientation: "horizontal",
      tooltips: false,
      range: {
        min: 0,
        max: 1
      }
    });
  }

  if (Template.currentData().graph.specificOptions) {
    $(".event_donutRatio")[0].noUiSlider.set(templateData.graph.specificOptions.donutRatio);
  } else {
    $(".event_donutRatio")[0].noUiSlider.set(GraphConfig.getGraphType("pie").options.donutRatio);
  }

  //noUiSlider outer arc radius
  //$(".event_outer")[0].noUiSlider.on("slide", (value)=>{
  //	this.outer.set(value[0]);
  //});

  //$(".event_outer")[0].noUiSlider.on("change", function (value) {
  //	const options = templateData.graph.specificOptions || {};

  //	options.arcsRadius.outer = value[0];
  //	Meteor.callWithLock("updateSetting", "graph", templateData.graph._id, "specificOptions", options, processErrorLoc(152));
  //});

  //noUiSlider donutRatio
  $(".event_donutRatio")[0].noUiSlider.on("slide", (value)=>{
    this.donutRatio.set(value[0]);
  });

  $(".event_donutRatio")[0].noUiSlider.on("change", function (value) {
    const options = templateData.graph.specificOptions || {};

    options.donutRatio = value[0];
    Meteor.callWithLock("updateSetting", "graph", templateData.graph._id, "specificOptions", options, processErrorLoc(153));
  });
});
