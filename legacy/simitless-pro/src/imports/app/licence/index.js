import { Router } from '/imports/router/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/app/licence/client/licenceApp.js'),
			import('/imports/app/licence/client/blazeLicenceHelpers.js')
		]);
	},
};

Router.buildroute({
	url: '/a/:appUrlId/license',
  name: 'licenceApp',
  template: 'licence',
  title: "Application License",
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/type/:typeId/license',
  name: 'licenceType',
  template: 'licence',
  title: "Data Type License",
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/licence',
  name: 'licenceApp',
  template: 'licence',
  title: "Application Licence",
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/type/:typeId/licence',
  name: 'licenceType',
  template: 'licence',
  title: "Data Type Licence",
	imports
});
