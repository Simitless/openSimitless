import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { WorkflowConfig } from '/imports/workflows/workflowConfig.js';
import { UpdateFunctions } from '/imports/tools/methodsUpdate.js';
import { Workflows, WorkflowSteps, WorkflowRun } from '/imports/database/collections/workflows.js';
import { Random } from 'meteor/random';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsWorkflows.js");

export const WorkflowFunctions = {
  createWorkflow: function (callerId, userId, workflowContext) {
    SimLog.path({callerId, userId, workflowContext});
    check(workflowContext, Object);
    const now = (new Date()).toISOString();
    return Workflows.insert({
      on:  now,
      by: userId,
      mod: now,
      modby: userId,
      appId: workflowContext.appId,
      orgId: workflowContext.orgId,
      name: workflowContext.name,
      structVisible: true,
      trigger: [
        {
          id: "wftrig"+Random.id(),
          type: "manual",
        }
      ],
    });
  },
  removeWorkflow: function (callerId, userId, workflowId) {
    SimLog.path({callerId, userId, workflowId});
    check(workflowId, String);

    if(Workflows.findOne({_id: workflowId}, {fields: {_id: 1}})){
      // delete WorkflowSteps for that workflow as well
      WorkflowSteps.find({wfId: workflowId}).forEach(function(workflowStep){
        WorkflowFunctions.removeWorkflowStep(callerId, userId, workflowStep._id);
      });
      Workflows.remove({_id: workflowId});
    }
  },
  addWorkflowTrigger: function (callerId, userId, workflowId, triggerCode) {
    SimLog.path({callerId, userId, workflowId, triggerCode});
    check(workflowId, Match.DocumentId);
    check(triggerCode, String);

    Workflows.update({_id: workflowId}, {$push: {
      trigger: {id: "wftrig"+Random.id(), type: triggerCode},
    }});

    return true;
  },
  removeWorkflowTrigger: function (callerId, userId, workflowId, triggerId) {
    SimLog.path({callerId, userId, workflowId, triggerId});
    check(workflowId, Match.DocumentId);
    check(triggerId, Match.DocumentId);

    Workflows.update({_id: workflowId}, {$pull: {'trigger': {id: triggerId}}});
    return true;
  },
  createWorkflowStep: async function (callerId, userId, workflowId, prevWorflowStep) {
    SimLog.path({callerId, userId, workflowId, prevWorflowStep});
    check(workflowId, Match.DocumentId);
    check(prevWorflowStep, String);
    //TODO check prevWorflowStep is actually a step of workflowId

    const workflow = Workflows.findOne({_id: workflowId},{fields: {appId: 1, orgId: 1, next: 1}});

    const prevStep = (prevWorflowStep != "start")? WorkflowSteps.findOne(prevWorflowStep,{fields: {stepType: 1, next: 1}}) : null;
    const newStepType = (prevStep)? WorkflowConfig.getWorkflowLogicalNext(prevStep.stepType) : "create";

    const modDate = (new Date()).toISOString();
    const workflowStep = {
      wfId: workflowId,
      appId: workflow.appId,
      orgId: workflow.orgId,
      on: modDate,
      by: userId,
      mod: modDate,
      modby: userId,
      stepType: newStepType,
      in: WorkflowConfig.getWorkflowDefaultInSettings(newStepType, prevStep && prevStep.stepType),
    }

    if(prevWorflowStep == "start"){
      workflowStep.next = workflow.next;
    }else{
      if(prevStep.next){
        workflowStep.next = prevStep.next;
      }
    }

    const newId = WorkflowSteps.insert(workflowStep);

    if(prevWorflowStep == "start"){
      await UpdateFunctions.updateSetting(callerId, userId, "workflow", workflowId, "next", newId, true);
    }else{
      await UpdateFunctions.updateSetting(callerId, userId, "workflowstep", prevWorflowStep, "next", newId, true);
    }

    return newId;
  },
  removeWorkflowStep: function (callerId, userId, workflowStepId) {
    SimLog.path({callerId, userId, workflowStepId});
    check(workflowStepId, Match.DocumentId);
    const step = WorkflowSteps.findOne(workflowStepId,{fields: {next: 1}});
    if(step){
      // update previous steps to next step if one
      if(step.next){
        WorkflowSteps.update({next: workflowStepId},{$set: {next: step.next}}, {multi: true});
        Workflows.update({next: workflowStepId},{$set: {next: step.next}});
      }else{
        WorkflowSteps.update({next: workflowStepId},{$unset: {next: null}}, {multi: true});
        Workflows.update({next: workflowStepId},{$unset: {next: null}});
      }
      WorkflowSteps.remove({_id: workflowStepId}); //finally remove the step
    }
  },
  changeWorkflowStep: function(callerId, userId, workflowStepId, stepType){
    SimLog.path({callerId, userId, workflowStepId, stepType});
    check(workflowStepId, Match.DocumentId);
    check(stepType, String);
    const prevSteps = WorkflowSteps.find({next: workflowStepId},{fields: {stepType: 1, next: 1}}).fetch();

    if(prevSteps.length == 1){
      WorkflowSteps.update({_id: workflowStepId}, {$set: {
        stepType: stepType,
        in: WorkflowConfig.getWorkflowDefaultInSettings(stepType, prevSteps[0].stepType),
      }});
    }else if(prevSteps.length == 0){
      WorkflowSteps.update({_id: workflowStepId}, {$set: {
        stepType: stepType,
        in: WorkflowConfig.getWorkflowDefaultInSettings(stepType),
      }});
    }else{
      console.warn("moreThanOnePreviousStep - changeWorkflowStep", prevSteps, workflowStepId, stepType);
      WorkflowSteps.update({_id: workflowStepId}, {$set: {
        stepType: stepType,
        in: WorkflowConfig.getWorkflowDefaultInSettings(stepType, prevSteps[0].stepType),
      }});
    }
  },
  workflowStepVariableSetting: function(callerId, userId,workflowStepId, variableCode, field, value){
    SimLog.path({callerId, userId, workflowStepId, variableCode, field, value});
    check(workflowStepId, Match.DocumentId);
    check(variableCode, String);
    check(field, Match.OneOf("src","prevVar","prevVarStepId","typeId", "dataId", "parentDataId", "parentTypeId", "subTypes"));
    check(value, Match.Any);
    const step = WorkflowSteps.findOne({_id: workflowStepId});

    if(step){
      const varDef = _.findWhere(WorkflowConfig.getWorkflowStepDefinition(step.stepType).in, {code: variableCode});

      // make modification
      const modif = {};
      if(value){
        modif["$set"] = { ["in.$."+field]: value };
        if(field == "src" && value == "prev"){
          if(varDef.compatible && varDef.compatible.length > 0){
            modif["$set"]["in.$.prevVar"] = varDef.compatible[0];
          }
        }
      }else{
        modif["$unset"] = { ["in.$."+field]: null };
      }

      WorkflowSteps.update({_id: workflowStepId, "in.code": variableCode}, modif);


      // if src field, carry out auto matching
      if(field == "src" || field == "prevVarStepId"){
        if(varDef.requireMatchSiblingInherited && varDef.requireMatchSiblingInherited.length > 0){
          const dependentModif = {};
          if(value){
            dependentModif["$set"] = {["in.$."+field]: value};
          }else{
            dependentModif["$unset"] = {["in.$."+field]: null};
          }
          varDef.requireMatchSiblingInherited.forEach( (reqVarCode) => {
            WorkflowSteps.update({_id: workflowStepId, "in.code": reqVarCode}, dependentModif)
          });
        }

        if(value == "prev" && field == "src"){
          if(varDef.incompatibleSiblingInherited && varDef.incompatibleSiblingInherited.length > 0){
            varDef.incompatibleSiblingInherited.forEach((incompVarCode) => {
                WorkflowSteps.update({_id: workflowStepId,
                  in: { $elemMatch: {code: incompVarCode, src: "prev"} }
                  // "in.code": incompVarCode, "in.src": "prev"
                }, {$set: {"in.$.src": "def" }})//$unset: {"in.$.prevVar": null}
            });
          }
        }
      }else if(field == "parentTypeId"){
        if(_.findWhere(step.in, {code: "type"}))
          WorkflowSteps.update({_id: workflowStepId, "in.code": "type"}, {$unset: {"in.$.typeId": null}});
        if(_.findWhere(step.in, {code: "parentData"}))
          WorkflowSteps.update({_id: workflowStepId, "in.code": "parentData"}, {$unset: {"in.$.parentDataId": null}});
        if(_.findWhere(step.in, {code: "data"}))
          WorkflowSteps.update({_id: workflowStepId, "in.code": "data"}, {$unset: {"in.$.dataId": null}});
      }

      //done for changes

    }else throwError(5086);
  },
  runWorkflow: function (callerId, userId, workflowId) {
    SimLog.path({callerId, userId, workflowId});
    check(workflowId, Match.DocumentId);

    const workflow = Workflows.findOne(workflowId);
    const now = (new Date()).toISOString();

    const runId = WorkflowRun.insert({
      on:  now,
      by: userId,
      mod: now,
      modby: userId,
      wfId: workflowId,
      appId: workflow.appId,
      orgId: workflow.orgId,
      currStep: workflow.next,
      execOrder: [],
      active: true,
    });

    if(Meteor.isServer){
      WorkflowFunctions.runWorkflowSilentSteps(callerId, userId, runId);
    }

    return runId;
  },
  runWorkflowSilentSteps: function(callerId, userId, runId){
    SimLog.path({callerId, userId, runId});
    check(runId, Match.DocumentId);

    const run = WorkflowRun.findOne(runId);
    check(run, Match.ObjectIncluding({_id: Match.DocumentId}));

    if(run.active){
      const currentStep = WorkflowSteps.findOne({_id: run.currStep});
      const stepDef = WorkflowConfig.getWorkflowStepDefinition(currentStep.stepType);
      if(stepDef.silent){

        const modif = {
          $set: {prevStep: run.currStep},
          $push: {execOrder: run.currStep}
        };

        if(stepDef.repeatable || !run[currentStep._id])
          modif["$set"][currentStep._id] = stepDef.action(callerId, userId, WorkflowConfig.getInVars(run, currentStep, stepDef));

        if(currentStep.next){
          modif["$set"].currStep = currentStep.next;
        }else{
          modif["$set"].done = (new Date()).toISOString();
          modif["$set"].doneBy = userId,
          modif["$unset"] = { currStep: null, active: null };
        }

        WorkflowRun.update({_id: run._id}, modif);

        if(Meteor.isServer && currentStep.next){
          WorkflowFunctions.runWorkflowSilentSteps(callerId, userId, runId);
        }
      }else {
        SimLog.dev("Not Silent: The current step is not silent and require some action to be taken in the interface.", currentStep._id);
      }
    }else throwError(5087);
  },
  runWorkflowNextSteps: function(callerId, userId, runId){
    SimLog.path({callerId, userId, runId});
    check(runId, Match.DocumentId);

    const run = WorkflowRun.findOne(runId);
    check(run, Match.ObjectIncluding({_id: Match.DocumentId}));

    if(run.active){
      const currentStep = WorkflowSteps.findOne({_id: run.currStep});
      const stepDef = WorkflowConfig.getWorkflowStepDefinition(currentStep.stepType);

      const modif = {
        $set: {
          prevStep: run.currStep,
          [currentStep._id]: run[run.prevStep],
        },
        $push: {
          execOrder: run.currStep,
        }
      };
      if(currentStep.next){
        modif["$set"].currStep = currentStep.next;
      }else{
        modif.$set.done = (new Date()).toISOString();
        modif.$set.doneBy = userId;
        modif.$unset = { currStep: null, active: null };
      }

      WorkflowRun.update({_id: run._id}, modif);

      if(Meteor.isServer && currentStep.next)
        WorkflowFunctions.runWorkflowSilentSteps(callerId, userId, runId);
    }else throwError(5087);
  },
  cancelWorkflowRun: function(callerId, userId, runId){
    SimLog.path({callerId, userId, runId});
    check(runId, Match.DocumentId);

    WorkflowRun.update({_id: runId, active: true}, {
      $set: { done: (new Date()).toISOString(), doneBy: userId },
      $unset: { active: null }
    });
  },
};


Meteor.methods({
  createWorkflow: function (workflowContext) {
    SimLog.path({workflowContext});
    check(workflowContext, Object);
    SystemRoles.checkHasRight('create', 'workflow', workflowContext.appId, Meteor.user(), 314);

    return WorkflowFunctions.createWorkflow(Meteor.userId(), Meteor.userId(), workflowContext);
  },
  removeWorkflow: function (workflowId) {
    SimLog.path({workflowId});
    check(workflowId, String);
    SystemRoles.checkHasRight('delete', 'workflow', workflowId, Meteor.user(), 315);
    return WorkflowFunctions.removeWorkflow(Meteor.userId(), Meteor.userId(), workflowId);
  },
  addWorkflowTrigger: function (workflowId, triggerCode) {
    SimLog.path({workflowId, triggerCode});
    check(workflowId, Match.DocumentId);
    check(triggerCode, String);
    SystemRoles.checkHasRight('edit', 'workflow', workflowId, Meteor.user(), 316);
    return WorkflowFunctions.addWorkflowTrigger(Meteor.userId(), Meteor.userId(), workflowId, triggerCode);
  },
  removeWorkflowTrigger: function (workflowId, triggerId) {
    SimLog.path({workflowId, triggerId});
    check(workflowId, Match.DocumentId);
    check(triggerId, Match.DocumentId);
    SystemRoles.checkHasRight('edit', 'workflow', workflowId, Meteor.user(), 317);
    return WorkflowFunctions.removeWorkflowTrigger(Meteor.userId(), Meteor.userId(), workflowId, triggerId);
  },
  createWorkflowStep: async function (workflowId, prevWorflowStep) {
    SimLog.path({workflowId, prevWorflowStep});
    check(workflowId, Match.DocumentId);
    check(prevWorflowStep, String);
    SystemRoles.checkHasRight('edit', 'workflow', workflowId, Meteor.user(), 318);
    return await WorkflowFunctions.createWorkflowStep(Meteor.userId(), Meteor.userId(), workflowId, prevWorflowStep);
  },
  removeWorkflowStep: function (workflowStepId) {
    SimLog.path({workflowStepId});
    check(workflowStepId, Match.DocumentId);
    const workflowStep = WorkflowSteps.findOne({_id: workflowStepId}, {field: {wfId: 1}});
    check(workflowStep, Object);
    SystemRoles.checkHasRight('edit', 'workflow', workflowStep.wfId, Meteor.user(), 319);
    return WorkflowFunctions.removeWorkflowStep(Meteor.userId(), Meteor.userId(), workflowStepId);
  },
  changeWorkflowStep: function(workflowStepId, stepType){
    SimLog.path({workflowStepId, stepType});
    check(workflowStepId, Match.DocumentId);
    check(stepType, String);

    const workflowStep = WorkflowSteps.findOne({_id: workflowStepId}, {field: {wfId: 1}});
    check(workflowStep, Object);
    SystemRoles.checkHasRight('edit', 'workflow', workflowStep.wfId, Meteor.user(), 320);
    return WorkflowFunctions.changeWorkflowStep(Meteor.userId(), Meteor.userId(), workflowStepId, stepType);
  },
  workflowStepVariableSetting: function(workflowStepId, variableCode, field, value){
    SimLog.path({workflowStepId, variableCode, field, value});
    check(workflowStepId, Match.DocumentId);
    check(variableCode, String);
    check(field, String);
    check(value, Match.Any);
    const workflowStep = WorkflowSteps.findOne({_id: workflowStepId}, {field: {wfId: 1}});
    check(workflowStep, Object);
    SystemRoles.checkHasRight('edit', 'workflow', workflowStep.wfId, Meteor.user(), 321);
    return WorkflowFunctions.workflowStepVariableSetting(Meteor.userId(), Meteor.userId(), workflowStepId, variableCode, field, value);
  },
  runWorkflow: function (workflowId) {
    SimLog.path({workflowId});
    check(workflowId, Match.DocumentId);
    SystemRoles.checkHasRight('start', 'workflow', workflowId, Meteor.user(), 322);

    return WorkflowFunctions.runWorkflow(Meteor.userId(), Meteor.userId(), workflowId);
  },
  runWorkflowNextSteps: function (runId) {
    SimLog.path({runId});
    check(runId, Match.DocumentId);
    const run = WorkflowRun.findOne(runId, {fields: {wfId: 1}});
    SystemRoles.checkHasRight('start', 'workflow', run.wfId, Meteor.user(), 323);

    return WorkflowFunctions.runWorkflowNextSteps(Meteor.userId(), Meteor.userId(), runId);
  },
  cancelWorkflowRun: function (runId) {
    SimLog.path({runId});
    check(runId, Match.DocumentId);

    const run = WorkflowRun.findOne(runId, {fields: {wfId: 1}});
    SystemRoles.checkHasRight('cancel', 'workflow', run.wfId, Meteor.user(), 324);

    return WorkflowFunctions.cancelWorkflowRun(Meteor.userId(), Meteor.userId(), runId);
  },
});
