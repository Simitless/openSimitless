// import { Workflows, WorkflowsHistory, WorkflowSteps, WorkflowStepsHistory, WorkflowRun } from '/imports/database/collections/workflows.js';
import { Mongo } from 'meteor/mongo';

export const Workflows = new Mongo.Collection('workflows');
export const WorkflowsHistory = new Mongo.Collection('workflows_history');

export const WorkflowSteps = new Mongo.Collection('workflowsteps');
export const WorkflowStepsHistory = new Mongo.Collection('workflowsteps_history');

export const WorkflowRun = new Mongo.Collection('workflow_run');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [Workflows, WorkflowsHistory, WorkflowSteps, WorkflowStepsHistory, WorkflowRun].forEach(setupCollection);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Workflows = Workflows;
  global.DEV.WorkflowsHistory = WorkflowsHistory;
  global.DEV.WorkflowSteps = WorkflowSteps;
  global.DEV.WorkflowStepsHistory = WorkflowStepsHistory;
  global.DEV.WorkflowRun = WorkflowRun;
}
