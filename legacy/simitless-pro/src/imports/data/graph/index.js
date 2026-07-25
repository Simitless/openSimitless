import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/data/graph/client/'),

			Locale.addSource('graph'),
			import('/imports/data/graph/methodsGraphs.js'),
		]);
	},
	server: async function(){
		await Promise.all([
			import('/imports/data/graph/server/graphPublications.js'),

			// await Locale.addSource('graph'); -> loaded on main Locale def
			import('/imports/data/graph/methodsGraphs.js')
		]);
	}
};

async function titleFromGraph(){
	const urlid = Router.getParam('appUrlId');
	const graphId = Router.getParam('graphId');
	if(urlid && graphId){
		const { Applications } = await import('/imports/database/collections/applications.js');
		const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
		const { Graphs } = await import('/imports/database/collections/graphs.js');
		const graph = Graphs.findOne({ _id: graphId }, {fields: {title: 1}});
		if(app && graph){
			const appName = Locale.field(app, 'name', app);
			if(appName && graph.title) return Locale.translate(Router.getComputeRouteNameKey(), {app_name: appName, graph_name: graph.title});
		}
	}
}

Router.buildroute({
	url: '/a/:appUrlId/graph/',
  name: 'graphAppId',
  template: 'graphAppListLoader',
  title: Router.helpers.titleFromApp,
	imports
});


Router.buildroute({
	url: '/a/:appUrlId/graph/:graphId',
  name: 'graphId',
  template: 'graphViewLoader',
  title: titleFromGraph,
	imports
});


Router.buildroute({
	url: '/a/:appUrlId/graph/:graphId/edit',
  name: 'graphIdEdit',
  template: 'graphEditLoader',
  title: titleFromGraph,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/graph/:graphId/edit/context',
  name: 'graphIdEditContext',
  template: 'graphEditLoader',
  title: titleFromGraph,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/graph/:graphId/edit/select',
  name: 'graphIdEditSelect',
  template: 'graphEditLoader',
  title: titleFromGraph,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/graph/:graphId/edit/visual',
  name: 'graphIdEditVisual',
  template: 'graphEditLoader',
  title: titleFromGraph,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/graph/:graphId/edit/series',
  name: 'graphIdEditSeries',
  template: 'graphEditLoader',
  title: titleFromGraph,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/graph/:graphId/edit/settings',
  name: 'graphIdEditSettings',
  template: 'graphEditLoader',
  title: titleFromGraph,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/graph/:graphId/edit/use',
  name: 'graphIdEditUse',
  template: 'graphEditLoader',
  title: titleFromGraph,
	imports
});
