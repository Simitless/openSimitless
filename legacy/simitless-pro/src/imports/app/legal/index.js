import { Router } from '/imports/router/';

const imports = {
	client: async function(){
		await import('/imports/app/legal/client/legalApp.js');
	},
};

Router.buildroute({
	url: '/a/:appUrlId/legal',
  name: 'legalApp',
  template: 'legal',
	title: "App T&C",
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/product/:productId/legal',
  name: 'legalProd',
  template: 'legal',
	title: "Product T&C",
	imports
});
