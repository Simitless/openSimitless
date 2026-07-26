import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/workflows/client/'),

			Locale.addSource('workflow'),
			import('/imports/workflows/methodsWorkflows.js'),
			import('/imports/data/input/client/methodsData.js')
		]);
	},
	server: async function(){
		await Promise.all([
			import('/imports/workflows/server/workflowPublications.js'),

			// Locale.addSource('workflow'); -> loaded on main Locale def
			import('/imports/workflows/methodsWorkflows.js'),
			import('/imports/data/input/server/methodsData.js')
		]);
	}
};


async function titleFromWorkflow(){
	const urlid = Router.getParam('appUrlId');
	const wfId = Router.getParam('workflowId');
	if(urlid && wfId){
		const { Applications } = await import('/imports/database/collections/applications.js');
		const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
		const { Workflows, WorkflowSteps, WorkflowRun } = await import('/imports/database/collections/workflows.js');
		const wf = Workflows.findOne({ _id: wfId }, {fields: {name: 1}});
		if(app && wf){
			const appName = Locale.field(app, 'name', app);
			if(appName) return Locale.translate(Router.getComputeRouteNameKey(), {app_name: appName, workflow_name: wf.name || ""});
		}
	}
}


Router.buildroute({
	url: '/a/:appUrlId/workflow/',
  name: 'workflowAppId',
  template: 'workflowAppListLoader',
  title: Router.helpers.titleFromApp,
	imports
});


Router.buildroute({
	url: '/a/:appUrlId/workflow/:workflowId',
  name: 'workflowId',
  template: 'workflowViewLoader',
  title: titleFromWorkflow,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/workflow/:workflowId/run/:wfRunId',
  name: 'workflowRunId',
  template: 'workflowRunLoader',
	title: async function(){
		const urlid = Router.getParam('appUrlId');
		const wfId = Router.getParam('workflowId');
		const runId = Router.getParam('runId');
		if(urlid && wfId && runId){
			const { Applications } = await import('/imports/database/collections/applications.js');
			const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
			const { Workflows, WorkflowSteps, WorkflowRun } = await import('/imports/database/collections/workflows.js');
			const wf = Workflows.findOne({ _id: wfId }, {fields: {name: 1}});
			const run = WorkflowRun.findOne({ _id: runId }, {fields: {name: 1}});
			const step = WorkflowSteps.findOne({ _id: run.stepId}, {fields: {name: 1}});
			if(app && wf && run && step){
				const appName = Locale.field(app, 'name', app);
				if(appName) return Locale.translate(Router.getComputeRouteNameKey(), {app_name: appName, workflow_name: wf.name || "", step_name: step.name || ""});
			}
		}
	},
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/workflow/:workflowId/edit',
  name: 'workflowIdEdit',
  template: 'workflowEditLoader',
  title: titleFromWorkflow,
	imports
});

Router.buildroute({url:'/a/:appUrlId/workflow/:workflowId/edit/steps', redir:'/a/:appUrlId/workflow/:workflowId/?edit=workflow.steps'});
// Router.buildroute({
// 	url: '/a/:appUrlId/workflow/:workflowId/edit/steps',
//   name: 'workflowIdEditSteps',
//   template: 'workflowEditLoader',
//   title: titleFromWorkflow,
// 	imports
// });

Router.buildroute({url:'/a/:appUrlId/workflow/:workflowId/edit/steps/:stepId', redir:'/a/:appUrlId/workflow/:workflowId/?edit=workflow.steps.:stepId'});
// Router.buildroute({
// 	url: '/a/:appUrlId/workflow/:workflowId/edit/steps/:stepId',
//   name: 'workflowIdEditStepsId',
//   template: 'workflowEditLoader',
//   title: function(){
// 		const urlid = Router.getParam('appUrlId');
// 		const wfId = Router.getParam('workflowId');
// 		const stepId = Router.getParam('stepId');
// 		if(urlid && wfId && stepId){
// 			const { Applications } = await import('/imports/database/collections/applications.js');
// 			const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
//			const { Workflows, WorkflowSteps, WorkflowRun } = await import('/imports/database/collections/workflows.js');
// 			const wf = Workflows.findOne({ _id: wfId }, {fields: {name: 1}});
// 			const step = WorkflowSteps.findOne({ _id: stepId }, {fields: {name: 1}});
// 			if(app && wf && step){
// 				const appName = Locale.field(app, 'name', app);
// 				if(appName){
// 					return Locale.translate('route_title_compute_workflowIdEditStepsId', {app_name: appName, workflow_name: wf.name || "", step_name: step.name || ""});
// 				}
// 			}else if(app && wf && !step){
// 				const appName = Locale.field(app, 'name', app);
// 				if(appName){
// 					return Locale.translate('route_title_compute_workflowIdEditStepsId_noStep', {app_name: appName, workflow_name: wf.name || ""});
// 				}
// 			}
// 		}
// 	},
// 	imports
// });

Router.buildroute({url:'/a/:appUrlId/workflow/:workflowId/edit/setting', redir:'/a/:appUrlId/workflow/:workflowId/?edit=workflow.setting'});
// Router.buildroute({
// 	url: '/a/:appUrlId/workflow/:workflowId/edit/settings',
//   name: 'workflowIdEditSettings',
//   template: 'workflowEditLoader',
//   title: titleFromWorkflow,
// 	imports
// });

Router.buildroute({url:'/a/:appUrlId/workflow/:workflowId/edit/use', redir:'/a/:appUrlId/workflow/:workflowId/?edit=workflow.use'});
// Router.buildroute({
// 	url: '/a/:appUrlId/workflow/:workflowId/edit/use',
//   name: 'workflowIdEditUse',
//   template: 'workflowEditLoader',
//   title: titleFromWorkflow,
// 	imports
// });
