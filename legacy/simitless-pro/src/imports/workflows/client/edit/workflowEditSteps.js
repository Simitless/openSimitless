import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { WorkflowConfig } from '/imports/workflows/workflowConfig.js';
import { Workflows } from '/imports/database/collections/workflows.js';
import { Types } from '/imports/database/collections/types.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import '/imports/security/client/noaccess.js';
import '/imports/tools/client/validationColors/';
import './workflowEditSteps.html';

//console.log("LOAD workflowEditSteps.js");

Template.workflowEditSteps.helpers({
  getCurrentStep: function(){
    const edit = (Router.getQueryParam("edit") || '').split('.');
    return (edit.length > 2)?edit[2]:null;
  },
});

Template.workflowEditStart.helpers({
  availableTriggers: function(workflowId){
    const hasManualTrigger = !!Workflows.findOne({_id: workflowId, "trigger.type": "manual"});
    if(hasManualTrigger)
      return _.filter(WorkflowConfig.triggers, (trigger) => {trigger.code != "manual"})
    else
      return WorkflowConfig.triggers;
  },
  compatibleFirstStep: function(steps){
    if(steps){
      return _.filter(steps, (step)=>{
        for (let i = 0; i < step.in.length; i++) {
          if(step.in[i].src == "prev") return false;
        }
        return true;
      });
    }else{
      return [];
    }
  }
});

Template.workflowEditStart.events({
  'focus/blur/change/input .event_startText': throttleInput(function startText(event, template) {
    stopEvent(event, template, this);
    if(template.data.workflow.start != event.target.value)
      Meteor.callWithLock("updateSetting", "workflow", template.data.workflow._id, "start", event.target.value, processErrorLoc(327));
  }, {focus: lockField, blur: unlockField}),
  'submit .event_addTrigger': function (event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("addWorkflowTrigger", template.data.workflow._id, event.target.wftrigger.value, processErrorLoc(328));
  },
  'change .event_nextChanged': function (event, template) {
    stopEvent(event, template, this);
    const value = (s.isBlank(event.target.value) || event.target.value == null)? null: event.target.value;
    if(template.data.workflow.next != value){
      Meteor.callWithLock("updateSetting", "workflow", template.data.workflow._id, "next", value, processErrorLoc(329));
    }
  }
});

Template.workflowEditStartTrigger.events({
  'click .event_removeTrigger': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("removeWorkflowTrigger", template.data.workflow._id, template.data.trigger.id, processErrorLoc(330));
  }
});

Template.workflowEditEnd.events({
  'focus/blur/change/input .event_endText': throttleInput(function endText(event, template) {
    if(template.data.workflow.end != event.target.value)
      Meteor.callWithLock("updateSetting", "workflow", template.data.workflow._id, "end", event.target.value, processErrorLoc(331));
  }, {focus: lockField, blur: unlockField}),
});

Template.workflowEditStep.helpers({
  getPreviousSteps: function(steps, thisStepId){
    return _.where(steps, {next: thisStepId});
  },
  getVariableFromStep: function(stepInVariables, variableCode){
    return _.findWhere(stepInVariables, { code: variableCode });
  },
  compatibleNextIn: function(steps, parentOut){
    const outArray = parentOut.map(o => o.code);
    if(steps){
      return _.filter(steps, (step)=>{
        for (let i = 0; i < step.in.length; i++) {
          const inVar = step.in[i];
          const inDef = (inVar.src == "prev") ? WorkflowConfig.getWorkflowStepDefinition(inVar.code) : null;
          if(inDef && inDef.compatible && inDef.compatible.length > 0 && _.intersection(outArray, inDef.compatible).length <= 0){
            return false;
          }
        }
        return true;
      });
    }else{
      return [];
    }
  }
});

Template.workflowEditStep.events({
  'focus/blur/change/input .event_namechanged': throttleInput(function namechanged(event, template) {
    stopEvent(event, template, this);
    if(template.data.step.name != event.target.value){
      //TODO update to multi language
      Meteor.callWithLock("updateSetting", "workflowstep", template.data.step._id, 'name', event.target.value, processErrorLoc(332));
    }
  }, {focus: lockField, blur: unlockField}),
  'change .event_typechanged': function (event, template) {
    stopEvent(event, template, this);
    if(template.data.step.stepType != event.target.value)
      Meteor.callWithLock("changeWorkflowStep", template.data.step._id, event.target.value, processErrorLoc(333));
  },
  'change .event_nextChanged': function (event, template) {
    stopEvent(event, template, this);
    if(template.data.step.next != event.target.value){
      Meteor.callWithLock("updateSetting", "workflowstep", template.data.step._id, "next", event.target.value, processErrorLoc(334));
    }
  },
  'click .event_deleteStep': function (event, template) {
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('wf_delete_step_confirm'),
      title: Locale.translate('wf_delete_step_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, function (result){
      if (result)
        Meteor.callWithLock("removeWorkflowStep", template.data.step._id, processErrorLoc(335));
        Router.go("/a/"+template.data.app.urlid+"/workflow/"+template.data.workflow._id+"/?edit=workflow.steps.start")
    });
  },
});

Template.workflowStepInput.helpers({
  requiredSiblingSet: function(step, stepType, variableDef){
    if(variableDef.requireSiblingSet && variableDef.requireSiblingSet.length >0){
      for (let i = 0; i < variableDef.requireSiblingSet.length; i++) {
        const reqVar = _.findWhere(step.in, {code: variableDef.requireSiblingSet[i]})
        if(
          reqVar && reqVar.src // required Var has a value
          && (reqVar.src == "prev" && reqVar.prevVar)
          || (reqVar.src == "def" && reqVar[_.findWhere(stepType.in, {code: variableDef.requireSiblingSet[i]}).dbCode])
        ) return true
      }
      return false;
    }else return true;
  },
  isCompatibleInherited: function(variableDef, thisStep){
    const incompatibleVarToCheck = _.findWhere(thisStep.in, {code: variableDef.incompatibleSiblingInherited});
    if(incompatibleVarToCheck && incompatibleVarToCheck.src =="prev"){
      return false;
    }
    return true;
  },
  getCompatibleParentOut: function(compatible, previousSteps){
    const compatibleStepVar = []
    for(let i = 0; i < compatible.length; i++) {
      // for each suitable step, check compatibility and collect names
      const namesForVar = [];
      if(previousSteps){
        for(let j = 0; j < previousSteps.length; j++) {
          const stepDefinition = WorkflowConfig.getWorkflowStepDefinition(previousSteps[j].stepType);
          for(let k = 0; k < stepDefinition.out.length; k++) {
            if(stepDefinition.out[k].code == compatible[i]){
              if(stepDefinition.out[k]){
                namesForVar.push(previousSteps[j].name+" → "+Locale.translate(stepDefinition.out[k].name));
              }
            }
          }
        }
      }

      // went through the previous steps and listed them, aggregate the names
      if(namesForVar.length == previousSteps.length){
        compatibleStepVar.push({code: compatible[i], name: namesForVar.join(" / ")});
      }
    }

    return compatibleStepVar;
  },
  getEarlierSteps: function(compatible, steps, step){
    const totalStepsLoopPrevention = [];
    function buildJointStepHistory(stepId){

      if(!!~totalStepsLoopPrevention.indexOf(stepId)){
        return [];
      }else{
        totalStepsLoopPrevention.push(stepId);

        const parentTrails = [];
        const parentSteps = _.where(steps, {next: stepId});
        parentSteps.forEach((parentStep) => {
          const retTrail = buildJointStepHistory(parentStep._id)
          if(retTrail && retTrail.length > 0){
            parentTrails.push(retTrail);
          }
        });
        const result = _.intersection(...parentTrails);
        result.push(stepId);
        return result;
      }
    }

    const previousStepsIds = buildJointStepHistory(step._id);
    // convert this list of _id to full steps details
    const previousSteps = _.filter(steps, s => !!~previousStepsIds.indexOf(s._id));
    // check compatibility
    const compatibleStepVar = [];
    for(let i = 0; i < compatible.length; i++) {
      // for each suitable step, check compatibility and collect names
      for(let j = 0; j < previousSteps.length; j++) {
        if(!(step._id == previousSteps[j]._id)){
          const stepDefinition = WorkflowConfig.getWorkflowStepDefinition(previousSteps[j].stepType);
          for(let k = 0; k < stepDefinition.out.length; k++) {
            if(stepDefinition.out[k].code == compatible[i]){
              if(stepDefinition.out[k]){
                compatibleStepVar.push({
                  _id: previousSteps[j]._id,
                  code: compatible[i],
                  name: WorkflowConfig.getWorkflowStepName(previousSteps[j].stepType) + ": " + (previousSteps[j].name ? previousSteps[j].name: Locale.translate('wf_unnamed_step')) + " → " + Locale.translate(stepDefinition.out[k].name),
                });
              }
            }
          }
        }
      }
    }

    return compatibleStepVar;
  },
  getVariableFromStep: function(stepInVariables, variableCode){
    return _.findWhere(stepInVariables, { code: variableCode });
  },
  templateContext: function(app, steps, step, variable, variableDef){
    // console.log("TEMPLATE CONTEXT", {app, steps, step, variable, variableDef});
    const context = {
      app: app,
      currentVal: variable[variableDef.dbCode],
      update: function(value){
        if(!_.isEqual(variable[variableDef.dbCode], value))
          Meteor.callWithLock("workflowStepVariableSetting", step._id, variable.code, variableDef.dbCode, value, processErrorLoc(336));
      }
    };

    //add additional context based on variableDef.template
    if(variableDef.code =="type"){
      const varSettings = _.findWhere(step.in, {code: "parentType"});
      if(varSettings){
        if(varSettings.src == "def"){
          context.parentType = Types.findOne(varSettings.parentTypeId);
        }else if(varSettings.src == "prev"){
          const parentTypeId = WorkflowConfig.getLastDefinedValue(steps, step, varSettings.code);
          if(parentTypeId) context.parentType = Types.findOne(parentTypeId);
        }
      }
    }else if(variableDef.code =="data"){
      const varSettings = _.findWhere(step.in, {code: "type"});
      if(varSettings){
        if(varSettings.src == "def"){
          context.type = Types.findOne(varSettings.typeId);
        }else if(varSettings.src == "prev"){
          const typeId = WorkflowConfig.getLastDefinedValue(steps, step, varSettings.prevVar);
          if(typeId) context.type = Types.findOne(typeId);
        }
      }
    }else if(variableDef.code =="parentData"){
      const varSettings = _.findWhere(step.in, {code: "parentType"});
      if(varSettings){
        if(varSettings.src == "def"){
          context.type = Types.findOne(varSettings.parentTypeId);
        }else if(varSettings.src == "prev"){
          const parentTypeId = WorkflowConfig.getLastDefinedValue(steps, step, varSettings.prevVar);
          if(parentTypeId) context.type = Types.findOne(parentTypeId);
        }
      }
    }else if(variableDef.code =="subTypes"){
      const varSettings = _.findWhere(step.in, {code: "type"});
      if(varSettings){
        if(varSettings.src == "def"){
          context.type = Types.findOne(varSettings.typeId);
        }else if(varSettings.src == "prev"){
          const typeId = WorkflowConfig.getLastDefinedValue(steps, step, varSettings.prevVar);
          if(typeId) context.type = Types.findOne(typeId);
        }
      }
    }
    return context;
  },
});


Template.workflowStepInput.events({
  'click .event_setSrcPrev': function(event,template){
    stopEvent(event, template, this);
    if(template.data.variable.src != "prev")
      Meteor.callWithLock("workflowStepVariableSetting", template.data.step._id, template.data.variable.code, "src", "prev", processErrorLoc(337));
  },
  'click .event_setSrcDef': function(event,template){
    stopEvent(event, template, this);
    if(template.data.variable.src != "def")
      Meteor.callWithLock("workflowStepVariableSetting", template.data.step._id, template.data.variable.code, "src", "def", processErrorLoc(338));
  },
  'click .event_setNoVal': function(event,template){
    stopEvent(event, template, this);
    if(template.data.variable.src)
      Meteor.callWithLock("workflowStepVariableSetting", template.data.step._id, template.data.variable.code, "src", null, processErrorLoc(339));
  },
  'click .event_setPrevVar': function(event,template){
    stopEvent(event, template, this);
    if(!s.isBlank(event.target.value) && template.data.variable.prevVar != event.target.value){
      if(!!~event.target.value.indexOf(".")){
        const origin = event.target.value.split(".")
        Meteor.callWithLock("workflowStepVariableSetting", template.data.step._id, template.data.variable.code, "prevVarStepId", origin[0] , processErrorLoc(340));
        Meteor.callWithLock("workflowStepVariableSetting", template.data.step._id, template.data.variable.code, "prevVar", origin[1] , processErrorLoc(341));
      }else{
        Meteor.callWithLock("workflowStepVariableSetting", template.data.step._id, template.data.variable.code, "prevVarStepId", null , processErrorLoc(342));
        Meteor.callWithLock("workflowStepVariableSetting", template.data.step._id, template.data.variable.code, "prevVar", (!s.isBlank(event.target.value))? event.target.value: null , processErrorLoc(343));
      }
    }

  },
});
