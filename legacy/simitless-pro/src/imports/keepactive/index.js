import { Router } from '/imports/router/';

Router.buildroute({
	url: '/keepactive/',
  name: 'keepactive',
  template: 'keepactive',
	imports: {
		client: async function(){
			await Promise.all([
				import('/imports/keepactive/client/keepactive.js'),
				import('/imports/workspace/client/'),
				import('/imports/workspace/client/methodsWorkspaces.js'),

				import('/imports/workspace/workspaceIconSlingshot.js')
			]);
		},
		server: async function(){
			await Promise.all([
				import('/imports/workspace/server/workspacePublications.js'),

				import('/imports/workspace/workspaceIconSlingshot.js'),
				import('/imports/workspace/server/methodsWorkspaces.js')
			]);
		}
	}
});
