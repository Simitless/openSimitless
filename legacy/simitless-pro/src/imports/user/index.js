import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/user/client/'),

			import('/imports/user/avatarSlingshot.js'),
			import('/imports/user/userMethods.js')
		]);
	},
	server: async function(){
		await Promise.all([
			import('/imports/user/server/invoicesPublications.js'),
			import('/imports/user/server/methodsEmailSearch.js'),
			import('/imports/user/server/methodsUserUpdate.js'),
			import('/imports/user/server/userPublications.js'),

			import('/imports/user/avatarSlingshot.js'),
			import('/imports/user/userMethods.js')
		]);
	}
};


Router.buildroute({
	url: '/user/',
	name: 'user',
	template: 'user',
	title: function(){
		const user = Meteor.user();
		if(user && ((user.profile && user.profile.name) || user.username)){
			const userName = (user.profile && user.profile.name) || user.username;
			return Locale.translate('route_title_compute_user', {username: userName});
		}
	},
	imports
});

Router.buildroute({
	url: '/user/security',
	name: 'usertabsecurity',
	template: 'user',
	imports
});

Router.buildroute({
	url: '/user/security/password',
	name: 'usertabsecurity.password',
	template: 'user',
	imports
});

// Router.buildroute({
// 	url: '/user/security/forgot',
// 	name: 'usertabsecurity.forgot',
// 	template: 'user',
// 	imports
// });

Router.buildroute({
	url: '/user/security/email',
	name: 'usertabsecurity.email',
	template: 'user',
	imports
});

Router.buildroute({
	url: '/user/security/delete',
	name: 'usertabsecurity.delete',
	template: 'user',
	imports
});

Router.buildroute({
	url: '/user/security/sessions',
  name: 'usertabsecurity.sessions',
  template: 'user',
	imports
});

Router.buildroute({
	url: '/user/billing',
	name: 'usertabbilling',
	template: 'user',
	imports
});

Router.buildroute({ url: '/user/preferences', redir:'/user/preference' });
Router.buildroute({
	url: '/user/preference',
	name: 'usertabpreference',
	template: 'user',
	imports
});

Router.buildroute({
	url: '/user/activity',
	name: 'usertabactivity',
	template: 'user',
	imports
});

Router.buildroute({
	url: '/user/referrer',
	name: 'usertabreferrer',
	template: 'user',
	imports
});

// Router.buildroute({
// 	url: '/w/:wsUrlId/invoice/:invoiceId/',
// 	name: 'invoiceId',
// 	template: 'invoice',
// 	title: function(){
//			import { Invoices } from '/imports/database/collections/invoices.js';
// 		 const invoice = Invoices.findOne({$or: [{id: Router.getParam("invoiceId")}, {_id: Router.getParam("invoiceId")}]});
// 		 if(invoice && invoice.date){
// 			 return Locale.translate('route_title_compute_invoiceId_'+((invoice.closed)?((invoice.paid)?"paid":((invoice.forgiven)?"forgiven":"unpaid")):"unpaid"), {invoice_date: new Date(invoice.date).toLocaleDateString()});
// 		 }
// 	},
// 	imports: {
// 		client: async function(){
// 			await import('/imports/user/client/billing/invoice.js');
// 		},
// 		server: async function(){
// 			await import('/imports/user/server/invoicesPublications.js');
// 		}
// 	}
// });
