import { Router } from '/imports/router/';

Router.buildroute({
	url: '/pricing',
  name: 'pricing',
  template: 'pricing',
	imports: {
		client: async function(){
			await Promise.all([
				Locale.addSource('workspace'),
				import('/imports/sell/pricing/client/pricing.js'),
			]);
		},
		server: async function(){
			await import('/imports/sell/pricing/server/pricingPublication.js');
		}
	}
});

Router.buildroute({
	url: '/simulator',
  name: 'simulator',
  template: 'simulator',
	imports: {
		client: async function(){
			await Promise.all([
				Locale.addSource('workspace'),
				import('/imports/sell/pricing/client/simulator.js'),
			]);
		},
		server: async function(){
			await import('/imports/sell/pricing/server/pricingPublication.js');
		}
	}
});

Router.buildroute({url: '/tarif', redir: '/pricing'});
Router.buildroute({url: '/tarifs', redir: '/pricing'});
Router.buildroute({url: '/prix', redir: '/pricing'});
Router.buildroute({url: '/price', redir: '/pricing'});
Router.buildroute({url: '/pricin', redir: '/pricing'});
Router.buildroute({url: '/pricng', redir: '/pricing'});
