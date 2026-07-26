import { Router } from '/imports/router/';

Router.buildroute({
	url: '/a/:appUrlId/prospects',
  name: 'prospectApp',
  template: 'prospectsLoader',
  title: Router.helpers.titleFromApp,
	imports: {
		client: async function(){
			await import('/imports/sell/prospects/client/prospects.js');
		},
		server: async function(){
			await Promise.all([
				import('/imports/sell/prospects/server/prospectPublications.js'),
				import('/imports/sell/prospects/server/methodsProspects.js')
			]);
		}
	}
});
