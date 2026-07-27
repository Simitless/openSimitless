import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Applications } from '/imports/database/collections/applications.js';
import { WorkflowConfig } from '/imports/workflows/workflowConfig.js';
import { Workflows, WorkflowSteps } from '/imports/database/collections/workflows.js';
import flowchart from 'flowchart.js'
import './workflowRender.html';

//console.log("LOAD workflowRender.js");

Template.workflowRenderLoader.onCreated(function () {
  this.autorun(() => {
    const context = Template.currentData();
    if(context && context.workflowId || Router.getParam("workflowId")){
      Meteor.subscribeTemplate(this, "workflow.details.edit", (context && context.workflowId) ? context.workflowId : Router.getParam("workflowId"));
    }
  });
});

Template.workflowRenderLoader.helpers({
  workflowData: function (workflowId) {
    return Workflows.findOne({ _id: workflowId ? workflowId : Router.getParam("workflowId") });
  },
  workflowSteps: function(workflowId){
    return WorkflowSteps.find({wfId: workflowId}).fetch();
  }
});

Template.workflowRender.onRendered(function () {
  this.autorun(() => {
    const context = Template.currentData();
    const workflow = context.workflow;
    const edit = context.edit;
    const disabledView = context.disabledView;
    const currentStepId = context.currentStepId;
    const wfSettings = {
      'x': 0, 'y': 0,
      'line-width': 3, 'line-length': ((edit)?10:20), 'text-margin': 10, 'font-size': 14,
      'font-color': ((disabledView)?'lightgrey':'black'),
      'line-color': ((disabledView)?'lightgrey':'black'),
      'element-color': ((disabledView)?'lightgrey':'black'),
      'fill': 'white',
      'yes-text': 'yes', 'no-text': 'no', 'arrow-end': ((edit)?'none':'block'), 'scale': 1, //block
      // style symbol types
      'symbols': {
        'start': {
          // 'font-color': 'red',
          // 'element-color': 'green',
          // 'fill': 'yellow'
        },
        'end':{
          // 'class': 'end-element'
        }
      },
      'flowstate' : {
        // 'open': { 'fill': '#1c3144', 'font-size': 15, 'font-weight': 'bold'},
        // 'past' : { 'fill' : '#CCCCCC', 'font-size' : 12},
        // 'current' : {'fill' : 'yellow', 'font-color' : 'red', 'font-weight' : 'bold'},
        // 'future' : { 'fill' : '#F2AF29'},
        // 'request' : { 'fill' : 'blue'},
        // 'invalid': {'fill' : '#444444'},
        // 'approved' : { 'fill' : '#58C4A3', 'font-size' : 12, 'yes-text' : 'APPROVED', 'no-text' : 'n/a' },
        // 'rejected' : { 'fill' : '#C45879', 'font-size' : 12, 'yes-text' : 'n/a', 'no-text' : 'REJECTED' },
      }
    };

    //start node
    let flowDef = "st=>start: "+Locale.translate("wf_start_step")+((edit)?"|step_start":"")+"\n"
    let linksDef = "st->";

    wfSettings.flowstate["step_start"] = (edit)? {
      'fill' : '#F2AF29',
      'class': "workflowEvent node_start event_goToNode " ,
    } : {};

    if(currentStepId == "start"){
      wfSettings.flowstate["step_start"]['fill'] = '#1c3144';
      wfSettings.flowstate["step_start"]['element-color'] = '#14212E';
      wfSettings.flowstate["step_start"]['font-color'] = 'white',
      wfSettings.flowstate["step_start"]['font-size'] = 15;
      wfSettings.flowstate["step_start"]['font-weight'] = 'bold';
    }

    if(edit == "add"){
      // wfSettings.flowstate["step_start"]['line-length'] = 2;
      flowDef += "startAdd=>operation: +|add_start\n";
      wfSettings.flowstate["add_start"] = {
        'text-margin': 5, 'fill' : '#88B04B',
        'font-size' : 18, 'font-weight': 'bold',
        'class': "workflowEvent node_start event_addStep ",
      };
      linksDef += "startAdd->";
    }
    // else if(edit){
    //   // wfSettings.flowstate["step_start"]['line-length'] = 2;
    //   flowDef += "startAdd=>operation: +|add_start\n";
    //   wfSettings.flowstate["add_start"] = {
    //     'text-margin': 5, 'fill' : '#88B04B',
    //     'font-size' : 18, 'font-weight': 'bold',
    //     'class': "workflowEvent node_start event_addStep ",
    //   };
    // }

    //add other nodes
    if(workflow && workflow.next){
      linksDef += workflow.next+"\n";

      // define steps
      // + "op1=>operation: My Operation\n"
      // + "sub1=>subroutine: My Subroutine\n"
      // + "cond=>condition: Yes or No?\n"
      // + "io=>inputoutput: catch something...\n"
      for(let i = 0; i < context.steps.length; i++) {
        const step = context.steps[i];
        flowDef += step._id+"=>operation: "+WorkflowConfig.getWorkflowStepName(step.stepType)+": "+(step.name || Locale.translate('wf_unnamed_step'))+ "|step_"+step._id +"\n";
        linksDef += step._id+"->";

        wfSettings.flowstate["step_"+step._id] = (edit) ? {
          'fill' : '#F2AF29',
          'class': "workflowEvent node_"+step._id+" event_goToNode ",
        }: {};

        if(edit == "add"){
          // wfSettings.flowstate["step_"+step._id]['line-length'] = 2;
          flowDef += step._id+"Add=>operation: +|add_"+step._id+"\n";
          wfSettings.flowstate["add_"+step._id] = {
            'text-margin': 5, 'fill' : '#88B04B',
            'font-size' : 18, 'font-weight': 'bold',
            'class': "workflowEvent node_"+step._id+" event_addStep ",
          };
          linksDef +=  step._id+"Add->";
        }

        if(currentStepId == step._id){
          wfSettings.flowstate["step_"+step._id]['fill'] = '#1c3144';
          wfSettings.flowstate["step_"+step._id]['element-color'] = '#14212E';
          wfSettings.flowstate["step_"+step._id]['font-color'] = 'white',
          wfSettings.flowstate["step_"+step._id]['font-size'] = 15;
          wfSettings.flowstate["step_"+step._id]['font-weight'] = 'bold';
        }

        if(step.next){
          linksDef += step.next+"\n";
        }else{
          linksDef += "e\n";
        }
      }

    }else{
      //no steps, end here
      linksDef+="e\n";
    }

    //end node
    flowDef += "e=>end: "+Locale.translate("wf_end_step")+"|step_end\n";

    wfSettings.flowstate["step_end"] = (edit)? {
      'fill' : '#F2AF29',
      'class': "workflowEvent node_end"+" event_goToNode ",
    } : {};

    if(currentStepId == "end"){
      wfSettings.flowstate["step_end"]['fill'] = '#1c3144';
      wfSettings.flowstate["step_end"]['element-color'] = '#14212E';
      wfSettings.flowstate["step_end"]['font-color'] = 'white',
      wfSettings.flowstate["step_end"]['font-size'] = 15;
      wfSettings.flowstate["step_end"]['font-weight'] = 'bold';
    }

    // add relationships
    flowDef += linksDef;

    this.$('#workflow_'+workflow._id).empty();
    flowchart.parse(flowDef).drawSVG('workflow_'+workflow._id, wfSettings);
  });
});

Template.workflowRender.helpers({
  hasNoEnd: function(steps){
    if(steps && steps.length > 0){
      return _.filter(steps, (step) => {return !step.next}).length == 0;
    }else return false;
  }
});

Template.workflowRender.events({
  'click .event_addStep': function(event, template){
    stopEvent(event, template, this);
    let diagStep = event.target;
    while(!_.contains(diagStep.classList, "workflowEvent")){
      diagStep = diagStep.parentElement;
    }
    const stepId = _.find(diagStep.classList, (c) => {return s.startsWith(c, "node_")}).split("_")[1];
    Meteor.callWithLock("createWorkflowStep", template.data.workflow._id, stepId, (error, result) => {
      Router.go("/a/"+template.data.app.urlid+"/workflow/"+template.data.workflow._id+"/?edit=workflow.steps."+result);
    });
  },
  'click .event_goToNode': function(event, template){
    stopEvent(event, template, this);
    let diagStep = event.target;
    while(!_.contains(diagStep.classList, "workflowEvent")){
      diagStep = diagStep.parentElement;
    }
    const stepId = _.find(diagStep.classList, (c) => {return s.startsWith(c, "node_")}).split("_")[1];
    Router.go("/a/"+template.data.app.urlid+"/workflow/"+template.data.workflow._id+"/?edit=workflow.steps."+stepId);
  },
});
