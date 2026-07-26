import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/data/import/client/importData.js'),
			Locale.addSource('import')
		]);
	},
	server: async function(){
		// await Locale.addSource('import');  -> loaded on main Locale def
	},
};

Router.buildroute({
	url: '/a/:appUrlId/import/',
  name: 'app.import',
  template: 'importData',
  title: Router.helpers.titleFromApp,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/type/:typeId/import/',
  name: 'type.import',
  template: 'importData',
  title: Router.helpers.titleFromApp,
	imports
});
