import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workflows, WorkflowSteps, WorkflowRun } from '/imports/database/collections/workflows.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("workflow.list", function(appUrlId, skip, limit){
	SimLog.publish(this, {appUrlId, skip, limit});
	check(appUrlId, String);
	check(skip, Number);
	check(limit, Number);

	try{
		check(appUrlId, String);
		check(skip, Match.Maybe(Match.Integer));
		check(limit, Match.Maybe(Match.Integer));

		const app = Applications.findFromUrlId(appUrlId,{fields: {_id: 1, urlid: 1}});

		SystemRoles.checkHasRight('view', 'workflow', app._id, this.userId, 283);

		const settings = {sort: [["active",1],["on",-1]], fields: {dataCache: 0}};
		if(skip) settings.skip = skip;
		if(limit) settings.limit = limit;

		const selector = {appId: app._id};
		if(!SystemRoles.hasRight('edit', 'workflow', app._id, this.userId, 250)){
			selector.active = true
		}
		return Workflows.find(selector, settings);
	}catch(error){
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publishComposite("workflow.details.edit", function(workflowId){
	SimLog.publish(this, {workflowId});
	try{
		check(workflowId, Match.DocumentId);
    var workflowObject = Workflows.findOne({_id: workflowId});

    if(workflowObject){
  		SystemRoles.checkHasRight('view', 'workflow', workflowObject.appId, this.userId, 282);
			return {
		    find: function() {
					check(arguments, [Match.Any]);
					SimLog.publishComposite(this ,"workflow.details-workflow", workflowId);
		      return Workflows.find({_id: workflowId});
		    },
				children: [
					{
						find: function(workflow) {
							check(workflow, Match.ObjectIncluding({_id: Match.DocumentId}));
							SimLog.publishComposite(this ,"workflow.details-WorkflowSteps", workflow._id);
							return WorkflowSteps.find({wfId: workflow._id});
						},
						children: [
							{
								find: function(workflowStep) {
									check(workflowStep, Match.ObjectIncluding({_id: Match.DocumentId}));
									SimLog.publishComposite(this ,"workflow.details-WorkflowSteps-type", workflowStep._id);
									const ids = _.compact(_.flatten(workflowStep && workflowStep.in && _.isArray(workflowStep.in) && workflowStep.in.map((wfstin)=>{ return wfstin.subTypes}))) || [];
									SimLog.findIn(ids);
									return Types.find({_id: {$in: ids}});
								},
							},
							{
								find: function(workflowStep) {
									check(workflowStep, Match.ObjectIncluding({_id: Match.DocumentId}));
									SimLog.publishComposite(this ,"workflow.details-WorkflowSteps-type", workflowStep._id);
									const ids = _.compact(_.flatten(workflowStep && workflowStep.in && _.isArray(workflowStep.in) && workflowStep.in.map((wfstin)=>{ return wfstin.parentTypeId}))) || [];
									SimLog.findIn(ids);
									return Types.find({_id: {$in: ids}});
								},
								children: [
									{
										find: function(type, workflowStep) {
											check(type, Match.ObjectIncluding({_id: Match.DocumentId}));
											check(workflowStep, Match.ObjectIncluding({_id: Match.DocumentId}));
											SimLog.publishComposite(this ,"workflow.details-WorkflowSteps-data", workflowStep._id);
											const ids = _.compact(_.flatten(workflowStep && workflowStep.in && _.isArray(workflowStep.in) && workflowStep.in.map((wfstin)=>{ return wfstin.parentDataId}))) || [];
											SimLog.findIn(ids);
											return DataManager.getCollection(type._id).find({_id: {$in: ids}}, {fields: {displ: 1, displc: 1}});
										},
									},
								]
							},
							{
								find: function(workflowStep) {
									check(workflowStep, Match.ObjectIncluding({_id: Match.DocumentId}));
									SimLog.publishComposite(this ,"workflow.details-WorkflowSteps-type", workflowStep._id);
									const ids = _.compact(_.flatten(workflowStep && workflowStep.in && _.isArray(workflowStep.in) && workflowStep.in.map((wfstin)=>{ return wfstin.typeId}))) || [];
									SimLog.findIn(ids);
									return Types.find({_id: {$in: ids}});
								},
								children: [
									{
										find: function(type, workflowStep) {
											check(type, Match.ObjectIncluding({_id: Match.DocumentId}));
											check(workflowStep, Match.ObjectIncluding({_id: Match.DocumentId}));
											SimLog.publishComposite(this ,"workflow.details-WorkflowSteps-data", workflowStep._id);
											const ids = _.compact(_.flatten(workflowStep && workflowStep.in && _.isArray(workflowStep.in) && workflowStep.in.map((wfstin)=>{ return wfstin.dataId}))) || [];
											SimLog.findIn(ids);
											return DataManager.getCollection(type._id).find({_id: {$in: ids}}, {fields: {displ: 1, displc: 1}});
										},
									},
								]
							},
						]
					},
				]
			}
    }else{
      this.ready();
    }
	}catch(error){
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publishComposite("workflow.details", function(workflowId, skip, limit){
	SimLog.publish(this, {workflowId, skip, limit});
	try{
		check(workflowId, Match.DocumentId);
		check(skip, Match.Maybe(Match.Integer));
		check(limit, Match.Maybe(Match.Integer));
		SystemRoles.checkHasRight('view', 'workflow', workflowId, this.userId, 281);

		const settings = {sort: [["on",-1]]};
		if(skip) settings.skip = skip;
		if(limit) settings.limit = limit;

    var workflowObject = Workflows.findOne({_id: workflowId});

    if(workflowObject){
  		SystemRoles.checkHasRight('view', 'workflow', workflowObject.appId, this.userId, 281);
			return {
		    find: function() {
					check(arguments, [Match.Any]);
					SimLog.publishComposite(this ,"workflow.details-workflow", workflowId);
		      return Workflows.find({_id: workflowId});
		    },
				children: [
					{
						find: function(workflow) {
							check(workflow, Match.ObjectIncluding({_id: Match.DocumentId}));
							SimLog.publishComposite(this ,"workflow.details-WorkflowSteps", workflow._id);
							return WorkflowSteps.find({wfId: workflow._id});
						},
					},
					{
						find: function(workflow) {
							check(workflow, Match.ObjectIncluding({_id: Match.DocumentId}));
							SimLog.publishComposite(this ,"workflow.details-WorkflowRun", workflow._id);
							return WorkflowRun.find({wfId: workflow._id}, settings);
						},
						children: [
							{
								find: function(workflowRun) {
									check(workflowRun, Match.ObjectIncluding({_id: Match.DocumentId}));
									SimLog.publishComposite(this ,"workflow.details-workflowRun", workflowRun._id);
									SimLog.findIn(_.compact([workflowRun.by, workflowRun.doneBy]));
									return Meteor.users.find({_id: {$in: _.compact([workflowRun.by, workflowRun.doneBy])}}, {"profile.name": 1});
								},
							},
						]
					},
				]
			}
    }else{
      this.ready();
    }
	}catch(error){
		SimLog.catch(error);
		this.ready();
	}
});


Meteor.publishComposite("workflow.run", function(workflowRunId){
	SimLog.publish(this, {workflowRunId});
	try{
		check(workflowRunId, Match.DocumentId);
		SystemRoles.checkHasRight('start', 'workflow', workflowRunId, this.userId, 280);
		return {
	    find: function() {
				check(arguments, [Match.Any]);
				SimLog.publishComposite(this ,"workflow.run-workflowRun", workflowRunId);
	      return WorkflowRun.find({_id: workflowRunId});
	    },
			children: [
				{
			    find: function(workflowRun) {
						check(workflowRun, Match.ObjectIncluding({_id: Match.DocumentId}));
						SimLog.publishComposite(this ,"workflow.run-workflow", workflowRun._id);
			      return Workflows.find({_id: workflowRun.wfId});
			    },
					children: [
						{
							find: function(workflow) {
								check(workflow, Match.ObjectIncluding({_id: Match.DocumentId}));
								SimLog.publishComposite(this ,"workflow.run-WorkflowSteps", workflow._id);
								return WorkflowSteps.find({wfId: workflow._id});
							},
						},
					]
				}
			]
		}
	}catch(error){
		SimLog.catch(error);
		this.ready();
	}
});
