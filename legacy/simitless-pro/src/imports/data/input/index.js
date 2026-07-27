import { Router } from '/imports/router/';

const imports = {
	client: async function(){
		await Promise.all([
			import('/imports/data/input/client/'),
		]);
	},
	postload: _.once(function(){
		// console.log("POST LOAD CODE TYPE started");
		// required, but probably not immediately
		import('/imports/data/input/client/methodsData.js');
		import('/imports/app/client/methodsTypes.js');
		import('/imports/app/client/methodsApplications.js');
		import('/imports/app/appIconSlingshot.js');
		import('/imports/app/appScreenshotSlingshot.js');
		import('/imports/data/input/fileSlingshot.js');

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

			// pre-load to speed up app reactivity later on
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
				// console.log("POST LOAD CODE TYPE done");
			}, 5000);
		});
	}),
	server: async function(){
		await Promise.all([
			import('/imports/data/input/fileSlingshot.js'),
			import('/imports/data/input/server/dataPublications.js'),
			import('/imports/data/input/server/userPublications.js'),
			import('/imports/data/input/server/methodsData.js'),
			import('/imports/data/transform/server/publicationTransformModel.js'),
			import('/imports/data/transform/server/methodTransformModel.js'),
			import('/imports/data/transform/methodTransformModel.js'),
			import('/imports/data/input/server/actions/sendSMTPEmails.js'),
			import('/imports/data/perspective/server/publicationPerspective.js'),
			import('/imports/data/perspective/methodPerspectives.js'),
		]);
	}
};

async function titleFromType(){
	const urlid = Router.getParam('appUrlId');
	const typeId = Router.getParam('typeId');
	if(urlid && typeId){
		const { Applications } = await import('/imports/database/collections/applications.js');
		const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
		const { Types } = await import('/imports/database/collections/types.js');
		const type = Types.findOne({ _id: typeId }, {fields: {i18n: 1, appId: 1, as: 1}});
		if(app && type){
			const { Locale } = await import('/imports/locales/');
			const appName = Locale.field(app, 'name', app);
			const typeName = Locale.field(type, 'name', app);
			if(appName && typeName){
				return Locale.translate(Router.getComputeRouteNameKey(), {app_name: appName, type_name: typeName}) || appName + ' - ' + typeName;
			}
		}
	}
}

Router.buildroute({
	url: '/a/:appUrlId/type/:typeId/',
	name: 'data.typeId',
	template: 'dataListLoaderFromUrl',
	title: Router.helpers.titleFromType,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/type/:typeId/data/',
	name: 'data.typeId.data',
	template: 'dataListLoaderFromUrl',
	title: Router.helpers.titleFromType,
	imports
});

Router.buildroute({
	url: '/a/:appUrlId/type/:typeId/data/:dataId/',
	name: 'data.dataId',
	template: 'dataLoaderFromUrl',
	title: async function(){
		const urlid = Router.getParam('appUrlId');
		const typeId = Router.getParam('typeId');
		const dataId = Router.getParam("dataId");
		if(urlid && typeId && dataId){
			const { Applications } = await import('/imports/database/collections/applications.js');
			const app = Applications.findFromUrlId(urlid, {fields: {i18n: 1, lang: 1, langs: 1}});
			const { Types } = await import('/imports/database/collections/types.js');
			const type = Types.findOne({ _id: typeId }, {fields: {i18n: 1, appId: 1, as: 1}});
			if(app && type){
				const { DataManager } = await import('/imports/tools/dataManager/dataManager.js');
				const data = DataManager.getCollection(type._id).findOne({ _id: dataId });
				if(data){
					const { Locale } = await import('/imports/locales/');
					const appName = Locale.field(app, 'name', app);
					const typeName = Locale.field(type, 'name', app);
					const dataDisplay = s(data.displ).replaceAll("&ensp;", "  ").replaceAll("&thinsp;", " ").value();
					if(appName && typeName && dataDisplay){
						return Locale.translate('route_title_compute_data_dataId', {app_name: appName, type_name: typeName, data_displ: dataDisplay}) || appName + ' - ' + typeName + ' - ' + dataDisplay;
					}
				}
			}
		}
	},
	imports
});
