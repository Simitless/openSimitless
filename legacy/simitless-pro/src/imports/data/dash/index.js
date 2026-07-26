import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/data/dash/client/'),
			import('/imports/data/dash/methodsDash.js'),

			Locale.addSource('dash'),
			Locale.addSource('graph'),
			import('/imports/data/graph/client/'),
			import('/imports/data/graph/methodsGraphs.js')
		]);
	},
	server: async function(){
		await Promise.all([
			import('/imports/data/dash/server/dashPublications.js'),
			import('/imports/data/dash/methodsDash.js'),

			import('/imports/data/graph/server/graphPublications.js'),
			import('/imports/data/graph/methodsGraphs.js')
		]);
	}
};

async function titleFromDash(){
	const urlid = Router.getParam('appUrlId');
	const dashId = Router.getParam('dashId');
	if(urlid && dashId){
		const { Applications } = await import('/imports/database/collections/applications.js');
		const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
		const { Dashboards } = await import('/imports/database/collections/dashboards.js');
		const dash = Dashboards.findOne({ _id: dashId }, {fields: {title: 1}});
		if(app && dash){
			const appName = Locale.field(app, 'name', app);
			if(appName && dash.name) return Locale.translate(Router.getComputeRouteNameKey(), {app_name: Locale.field(app, 'name', app), dash_name: dash.name});
		}
	}
}

Router.buildroute({
	url: '/a/:appUrlId/dashboard',
  name: 'dashAppId',
  template: 'dashAppListLoader',
  title: Router.helpers.titleFromApp,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/dashboard/:dashId',
  name: 'dashId',
  template: 'dashViewLoader',
  title: titleFromDash,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/dashboard/:dashId/edit',
  name: 'dashIdEdit',
  template: 'dashEditLoader',
  title: titleFromDash,
	imports
});
