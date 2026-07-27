import { Router } from '/imports/router/';

Router.buildroute({
	url: '/invitations/',
	name: 'invitations',
	template: 'invitations',
	imports: {
		client: async function(){
			await Promise.all([
				import('/imports/invitations/methodsInvitations.js'),
				import('/imports/invitations/client/invitations.js')
			]);
		},
		server: async function(){
			await Promise.all([
				import('/imports/invitations/methodsInvitations.js'),
				import('/imports/invitations/server/invitationsPublications.js')
			]);
		}
	}
});
