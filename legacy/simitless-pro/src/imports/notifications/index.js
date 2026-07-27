import { Router } from '/imports/router/';

Router.buildroute({
	url: '/notifications/',
	name: 'notifications',
	template: 'notifications',
	imports: {
		client: async function(){
			await import('/imports/notifications/client/notifications.js');
		},
		server: async function(){
			await Promise.all([
				import('/imports/invitations/methodsInvitations.js'),
				import('/imports/notifications/server/notificationsPublications.js'),
				import('/imports/notifications/server/methodsNotifications.js'),
				import('/imports/notifications/server/internalNotify.js')
			]);
		}
	}
});
