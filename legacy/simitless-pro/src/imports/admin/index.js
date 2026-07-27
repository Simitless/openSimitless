import { Router } from '/imports/router/';

const imports = {
	client: async function(){
		await import('/imports/admin/client/admin.js');
	},
	server: async function(){
		await Promise.all([
			import('/imports/admin/server/adminPublications.js'),
			import('/imports/admin/server/methodsErrorLog.js'),
			import('/imports/admin/server/serverStats.js'),
			import('/imports/admin/server/statsGenerator.js'),
		]);
	}
};

Router.buildroute({
	url: '/admin/',
	name: 'admin',
	template: 'simitlessAdmin',
	title: "Admin Menu",
	imports
});


Router.buildroute({
	url: '/admin/prospects',
	name: 'simitlessProspects',
	template: 'simitlessProspects',
	title: "Admin: Prospects",
	imports
});

Router.buildroute({
	url: '/admin/usersactions',
	name: 'simitlessUsersActions',
	template: 'simitlessUsersActions',
	title: "Admin: Users Actions",
	imports
});

Router.buildroute({
	url: '/admin/adminrights',
	name: 'adminrights',
	template: 'adminrights',
	title: "Admin: Rights management",
	imports
});

Router.buildroute({
	url: '/admin/numbers',
	name: 'admin.stats',
	template: 'adminstats',
	title: "Admin: Numbers & Stats",
	imports
});

Router.buildroute({
	url: '/admin/daystats',
	name: 'admin.daystats',
	template: 'admindaystats',
	title: "Admin: Day Stats",
	imports
});

Router.buildroute({
	url: '/admin/errors',
	name: 'admin.clientErrors',
	template: 'clientErrors',
	title: "Admin: Errors",
	imports
});

Router.buildroute({
	url: '/admin/webhooks',
	name: 'admin.webhooks',
	template: 'adminWebhooks',
	title: "Admin: Webhooks",
	imports
});


Router.buildroute({
	url: '/admin/status',
	name: 'admin.status',
	template: 'adminServerFacts',
	title: "Admin: Server Status",
	imports
});

Router.buildroute({
	url: '/admin/historysessions',
	name: 'admin.historySessions',
	template: 'historySessions',
	title: "Admin: History Sessions",
	imports
});

Router.buildroute({
	url: '/admin/apps',
	name: 'admin.apps',
	template: 'adminapps',
	title: "Admin: Workspaces & Applications",
	imports
});

Router.buildroute({url: '/admin/models/', redir: '/admin/models/apps'});
Router.buildroute({
	url: '/admin/models/apps',
	name: 'admin.models.apps',
	template: 'adminmodels',
	title: "Admin: App Models",
	imports
});
Router.buildroute({
	url: '/admin/models/types',
	name: 'admin.models.types',
	template: 'adminmodels',
	title: "Admin: Types Models",
	imports
});


Router.buildroute({
	url: '/admin/mailing',
	name: 'admin.mailing',
	template: 'mailingList',
	title: "Admin: User email preview",
	imports
});

Router.buildroute({
	url: '/admin/mailing/sent',
	name: 'admin.mailing.sent',
	template: 'mailingSent',
	title: "Admin: Email Sent",
	imports
});

Router.buildroute({
	url: '/admin/users/',
	name: "admin.adminUserList",
	template: "adminUserList",
	title: "Admin: User management",
	imports
});


Router.buildroute({
	url: '/admin/tags/',
	name: "admin.modelstags",
	template: "adminModelsTags",
	title: "Admin: Models Tags",
	imports
});


Router.buildroute({
	url: '/admin/sessions/',
	name: "admin.SessionsList",
	template: "adminSessionsList",
	title: "Admin: Usage Statistics",
	imports
});

// Router.buildroute({
// 	url: '/admin/status/',
// 	name: "serverStatus",
// 	template: "serverStatus",
// 	title: "Admin: Server Status",
//  imports
// });

Router.buildroute({
	url: '/admin/invoices',
	name: 'admin.invoice',
	template: 'admininvoice',
	title: "Admin: Invoices",
	imports
});
