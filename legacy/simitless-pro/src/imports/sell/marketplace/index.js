import { Router } from '/imports/router/';

Router.buildroute({
	url: '/market',
  name: 'marketplace',
  template: 'marketplace',
  layoutTemplate: 'marketlayout',
	imports: {
		client: async function(){
			await import('/imports/sell/marketplace/client/marketplace.js');
		},
		server: async function(){
			await import('/imports/sell/marketplace/server/marketplacePublication.js');
		}
	}
});

Router.buildroute({url: '/maket', redir: '/market'});
Router.buildroute({url: '/maret', redir: '/market'});
Router.buildroute({url: '/mrket', redir: '/market'});
Router.buildroute({url: '/maketplace', redir: '/market'});
Router.buildroute({url: '/marketplace', redir: '/market'});
Router.buildroute({url: '/m', redir: '/market'});
Router.buildroute({url: '/mkt', redir: '/market'});
Router.buildroute({url: '/marke', redir: '/market'});
Router.buildroute({url: '/open', redir: '/w/open'});
