import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/sell/landing/client/landing.js'),
			import('/imports/sell/landing/methodsLanding.js'),

			import('/imports/data/graph/client/'),  //TODO move graph loading to be entirely optional, just when it's needed on the landing page
			import('/imports/data/graph/methodsGraphs.js')
		]);
	},
	server: async function(){
		await Promise.all([
			import('/imports/sell/landing/server/landingPublications.js'),
			import('/imports/sell/landing/methodsLanding.js'),

			import('/imports/data/graph/server/graphPublications.js'),
			import('/imports/data/graph/methodsGraphs.js'),

			import('/imports/sell/prospects/server/methodsProspects.js')
		]);
	}
};



async function titleFromLanding(){
	const { Applications } = await import('/imports/database/collections/applications.js');
	const app =  Applications.findFromUrlId(Router.getParam("appUrlId"), {fields: {_id: 1}});
	if(app){
		const { LandingsPublished } = await import('/imports/database/collections/landings.js');
		const landing = LandingsPublished.findOne({appId: app._id });
		if(landing){
			const landingName = Locale.field(landing, 'name', app);
			if(landingName) return Locale.translate(Router.getComputeRouteNameKey(), {landing_name:  landingName});
		}
	}
 }


Router.buildroute({url: '/l/', redir:'/a/'});

Router.buildroute({url: '/a/:appUrlId/l/', redir:'/l/:appUrlId/'});
Router.buildroute({
	url: '/l/:appUrlId/',
  name: 'landingId',
  template: 'landingLoader',
  title: titleFromLanding,
  suffix: "",
  separator: "",
  layoutTemplate: 'landinglayout',
	imports,
});


Router.buildroute({ url:'/a/:appUrlId/l/edit', redir:'/l/:appUrlId/edit/'});
Router.buildroute({
	url: '/l/:appUrlId/edit',
  name: 'editLandingId',
  template: 'landingEditLoader',
  title: titleFromLanding,
	imports
});
