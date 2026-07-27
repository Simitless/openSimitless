import { Router } from '/imports/router/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/app/client/'),
		]);
	},
	postload: _.once(function(){
		// console.log("POST LOAD CODE APP started");
		// required, but probably not immediately
		import('/imports/app/client/methodsTypes.js');
		import('/imports/app/client/methodsApplications.js');
		import('/imports/app/appIconSlingshot.js');
		import('/imports/app/appScreenshotSlingshot.js');

		Meteor.defer(()=>{
			// pre-load to speed up app reactivity later on
			import('/imports/data/input/client/data.js');
			import('/imports/tools/client/popups/');
			import('/imports/database/collections/applications.js');
			import('/imports/database/collections/types.js');
			import('/imports/tools/client/bootbox.js');
			import('/imports/tools/client/toastr.js');
			import('/imports/security/systemRoles.js');
			import('/imports/tools/client/selectRecords.js');

			Meteor.setTimeout(async ()=>{
				const urlid = Router.getParam('appUrlId');
				if(urlid){
					const { Applications } = await import('/imports/database/collections/applications.js');
					const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
					if(app){
						const { Types } = await import('/imports/database/collections/types.js');
						const { SystemFields } = await import('/imports/tools/systemfields.js');
						const { default: importModule } = await import('/imports/tools/client/templateImport/dynamicImportsRegistry.js');
						Types.find({ appId: app._id }, {fields: {i18n: 1, appId: 1, as: 1}}).forEach((item, i) => {
							importModule((SystemFields.isFieldType(item.as,'object')? 'object.': 'inputs.') + item.as);
						});
					}
				}
				// console.log("POST LOAD CODE APP done");
			}, 5000);
		});
	}),
	server: async function(){
		await Promise.all([
			import('/imports/app/server/appPublications.js'),
			import('/imports/app/server/newTypeSearch.js'),
			import('/imports/app/server/methodsTypes.js'),
			import('/imports/app/server/methodsApplications.js'),
			import('/imports/app/appIconSlingshot.js'),
			import('/imports/app/appScreenshotSlingshot.js')
		]);
	}
};

Router.buildroute({
	url: '/a/:appUrlId/',
	name: 'app',
	template: 'appLoader',
	title: Router.helpers.titleFromApp,
	imports
});


Router.buildroute({url: '/a/:appUrlId/data/', redir: '/a/:appUrlId/type/'});
Router.buildroute({
	url: '/a/:appUrlId/type/',
	name: 'type',
	template: 'appLoader',
	title: Router.helpers.titleFromApp,
	imports
});
