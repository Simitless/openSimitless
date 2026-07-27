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
import './generalOptions.html';

Template.generalGraphOptions.onCreated(function () {
  this.marginLeft = new ReactiveVar(this.data.graph.generalOptions.margin.left);
  this.marginRight = new ReactiveVar(this.data.graph.generalOptions.margin.right);
  this.marginTop = new ReactiveVar(this.data.graph.generalOptions.margin.top);
  this.marginBottom = new ReactiveVar(this.data.graph.generalOptions.margin.bottom);


  this.autorun(()=>{
    const context = Template.currentData();
    this.marginLeft.set(context.graph.generalOptions.margin.left);
    this.marginRight.set(context.graph.generalOptions.margin.right);
    this.marginTop.set(context.graph.generalOptions.margin.top);
    this.marginBottom.set(context.graph.generalOptions.margin.bottom);
  });
});

Template.generalGraphOptions.helpers({
  svgLeftMargin() {
    return Template.instance().marginLeft.get();
  },
  svgRightMargin() {
    return Template.instance().marginRight.get();
  },
  svgTopMargin() {
    return Template.instance().marginTop.get();
  },
  svgBottomMargin() {
    return Template.instance().marginBottom.get();
  }
});

Template.generalGraphOptions.events({
  "click .event_setDefaultTopMargin"(event, template){
    stopEvent(event, template, this);
    const options = template.data.graph.generalOptions || {};
    if (!options.margin) options.margin = {};
    options.margin.top = GraphConfig.generalGraphOptions.margin.top;
    template.find(".event_svgTopMargin").noUiSlider.set(options.margin.top);
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(104));
  },
  "click .event_setDefaultLeftMargin"(event, template){
    stopEvent(event, template, this);
    const options = template.data.graph.generalOptions || {};
    if (!options.margin) options.margin = {};
    options.margin.left = GraphConfig.generalGraphOptions.margin.left;
    template.find(".event_svgLeftMargin").noUiSlider.set(options.margin.left);
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(105));
  },
  "click .event_setDefaultRightMargin"(event, template){
    stopEvent(event, template, this);
    const options = template.data.graph.generalOptions || {};
    if(!options.margin) options.margin = {};
    options.margin.right = GraphConfig.generalGraphOptions.margin.right;
    template.find(".event_svgRightMargin").noUiSlider.set(options.margin.right);
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(106));
  },
  "click .event_setDefaultBottomMargin"(event, template){
    stopEvent(event, template, this);
    const options = template.data.graph.generalOptions || {};
    if(!options.margin) options.margin = {};
    options.margin.bottom = GraphConfig.generalGraphOptions.margin.bottom;
    template.find(".event_svgBottomMargin").noUiSlider.set(options.margin.bottom);
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(107));
  },
  "click .event_showLegend"(event, template) {
    stopEvent(event, template, this);
    const options = Template.currentData().graph.generalOptions || {};
    options.showLegend = event.currentTarget.checked;
    Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "generalOptions", options, processErrorLoc(108));
  },
  "focus/blur/change/input .event_duration": throttleInput(function setDuration(event, template) {
    stopEvent(event, template, this);
    const options = template.data.graph.generalOptions || {};
    options.duration = event.currentTarget.value > 0 ? event.currentTarget.value : 0;
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(109));
  }, {focus: lockField, blur: unlockField}),
  // "focus/blur/change/input .event_width": throttleInput(function setWidth(event, template) {
  //   stopEvent(event, template, this);
  //   const options = template.data.graph.generalOptions || {};
  //   options.width = event.currentTarget.value > 0 ? parseInt(event.currentTarget.value) : 1140;
  //   options.height = (parseInt(options.width) - 30) * parseInt(template.data.graph.generalOptions.aspectY) / parseInt(template.data.graph.generalOptions.aspectX);
  //   Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(110));
  // }, {focus: lockField, blur: unlockField}),
  // "focus/blur/change/input .event_height": throttleInput(function setHeight(event, template) {
  //   stopEvent(event, template, this);
  //   const options = template.data.graph.generalOptions || {};
  //   options.height = event.currentTarget.value > 0 ? parseInt(event.currentTarget.value) : 840;
  //   options.width = parseInt(options.height) * parseInt(template.data.graph.generalOptions.aspectX) / parseInt(template.data.graph.generalOptions.aspectY) + 30;
  //   Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(111));
  // }, {focus: lockField, blur: unlockField}),
  "focus/blur/change/input .event_aspectX": throttleInput(function setAspectX(event, template){
    stopEvent(event, template, this);
    const options = template.data.graph.generalOptions || {};
    options.aspectX = event.currentTarget.value > 0 ? parseInt(event.currentTarget.value) : 4;
    options.height = parseInt(options.width ? options.width : 1140) / parseInt(options.aspectX) * parseInt(options.aspectY ? options.aspectY : 3);
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(112));
  }, {focus: lockField, blur: unlockField}),
  "focus/blur/change/input .event_aspectY": throttleInput(function setAspectY(event, template){
    stopEvent(event, template, this);
    const options = template.data.graph.generalOptions || {};
    options.aspectY = event.currentTarget.value > 0 ? parseInt(event.currentTarget.value) : 3;
    options.height = parseInt(options.width ? options.width : 1140) / parseInt(options.aspectX ? options.aspectX : 4) * parseInt(options.aspectY);
    Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "generalOptions", options, processErrorLoc(113));
  }, {focus: lockField, blur: unlockField}),
});

Template.generalGraphOptions.onRendered(function () {
  const instance = Template.instance();
  const templateData = Template.currentData();

  instance.findAll('.noUiSlider').forEach(function(element, index, array){
    noUiSlider.create(element, {
      start: 0,
      orientation: "horizontal",
      step: 1,
      connect: [true,false],
      tooltips: false,
      range: {
        min: 0,
        max: 500
      }
    });
  });

  let options = {};

  if (templateData.graph.generalOptions.margin) {
    $(".event_svgLeftMargin")[0].noUiSlider.set(templateData.graph.generalOptions.margin.left);
    $(".event_svgTopMargin")[0].noUiSlider.set(templateData.graph.generalOptions.margin.top);
    $(".event_svgRightMargin")[0].noUiSlider.set(templateData.graph.generalOptions.margin.right);
    $(".event_svgBottomMargin")[0].noUiSlider.set(templateData.graph.generalOptions.margin.bottom);
  } else {

    const margin = GraphConfig.generalGraphOptions.margin;

    $(".event_svgLeftMargin")[0].noUiSlider.set(margin.left);
    $(".event_svgTopMargin")[0].noUiSlider.set(margin.top);
    $(".event_svgRightMargin")[0].noUiSlider.set(margin.right);
    $(".event_svgBottomMargin")[0].noUiSlider.set(margin.bottom);
  }

  //noUiSlider left margin
  $(".event_svgLeftMargin")[0].noUiSlider.on("slide", function (value) {
    instance.marginLeft.set(value[0]);
  });

  $(".event_svgLeftMargin")[0].noUiSlider.on("change", function (value) {
    const options = templateData.graph.generalOptions || {};

    if (!options.margin)
      options.margin = {};

    options.margin.left = value[0];
    Meteor.callWithLock("updateSetting", "graph", templateData.graph._id, "generalOptions", options, processErrorLoc(114));
  });

  //noUiSlider top margin
  $(".event_svgTopMargin")[0].noUiSlider.on("slide", function (value) {
    instance.marginTop.set(value[0]);
  });

  $(".event_svgTopMargin")[0].noUiSlider.on("change", function (value) {
    const options = templateData.graph.generalOptions || {};

    if (!options.margin)
      options.margin = {};

    options.margin.top = value[0];
    Meteor.callWithLock("updateSetting", "graph", templateData.graph._id, "generalOptions", options, processErrorLoc(115));
  });

  //noUiSlider right margin
  $(".event_svgRightMargin")[0].noUiSlider.on("slide", function (value) {
    instance.marginRight.set(value[0]);
  });

  $(".event_svgRightMargin")[0].noUiSlider.on("change", function (value) {
    const options = templateData.graph.generalOptions || {};

    if (!options.margin)
      options.margin = {};

    options.margin.right = value[0];
    Meteor.callWithLock("updateSetting", "graph", templateData.graph._id, "generalOptions", options, processErrorLoc(116));
  });

  //noUiSlider bottom margin
  $(".event_svgBottomMargin")[0].noUiSlider.on("slide", function (value) {
    instance.marginBottom.set(value[0]);
  });

  $(".event_svgBottomMargin")[0].noUiSlider.on("change", function (value) {
    const options = templateData.graph.generalOptions || {};

    if (!options.margin)
      options.margin = {};

    options.margin.bottom = value[0];
    Meteor.callWithLock("updateSetting", "graph", templateData.graph._id, "generalOptions", options, processErrorLoc(117));
  });
});
