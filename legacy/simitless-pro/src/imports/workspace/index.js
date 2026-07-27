import { Router } from '/imports/router/';  //const { Router } = require('/imports/router/');
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';

// Router.buildroute({url: '/', redir: '/welcome'});

Router.buildroute({
	url: '/',
  name: 'root',
  // template: 'welcomeLoader',
	// layoutTemplate: 'welcomeLayout',
	action: async function(){
		try{
	  //   if(Meteor.userHasContent === undefined) Meteor.userHasContent = new ReactiveVar();
		//
		// 	let cancelRedir = false;
		// 	let redirCancellation = null;
		//
		// 	// set a default redirection for when it takes too long.
		// 	const defaultRedir = Meteor.setTimeout(()=>{
		// 		Router.redirect('/welcome')
		// 		// cancel redirection after a while to prevent disturbing users
		// 		 redirCancellation = Meteor.setTimeout(()=>{
		// 			cancelRedir = true;
		// 		}, 5000);
		// 	}, 1000);
		//
		//
	  //   Meteor.userHasContent.set(await Meteor.callAsync('userHasContent'));
		//
		// 	// clear the timeouts
		// 	Meteor.clearTimeout(defaultRedir);
		// 	if(redirCancellation) Meteor.clearTimeout(redirCancellation);
		//
		// 	if(!cancelRedir){
		// 		if(Meteor.userHasContent.get()){ // check if the user has any content before loading any more code and direct to the workspaces or to the welcome page
		// 			Router.redirect('/w/');
		// 		}else{
					// console.log("/ route goes to welcome page");
					//console.log('ROUTE', Router.getPath(). navigator);
					Router.redirect('/welcome'); // cannot use Router redir as it seems to make issue with language and double redirects
		// 		}
		// 	}
	  }catch(error){
			if(Meteor.isClient){
				const { processError, processErrorLoc } = await import('/imports/tools/client/processError.js');
				processError(error,658);
			}else{
				console.error(error);
			}
	  }
	},
	imports: {
		client: async function(){
			//console.log("LOAD welcomeLoader imports");
			// await Promise.all([
			// 	import('/imports/components/client/welcomeLayout.js'),
			// 	import('/imports/components/client/welcomeLoader.js'),
			// ]);
		},
		server: async function(){
			// await import('/imports/workspace/server/workspacePublications.js'); // userHasContent method is there
		}
	}
});

Router.buildroute({
	url: '/welcome',
  name: 'welcome',
  template: 'welcome',
	layoutTemplate: 'welcomeLayout',
	imports: {
		client: async function(){
			//console.log("LOAD welcome.js");
			await Promise.all([
				import('/imports/components/client/welcomeLayout.js'),
				import('/imports/components/client/welcome.js'),
			]);
		},
		server: async function(){
			await import('/imports/workspace/server/workspacePublications.js');
		}
	}
});


Router.buildroute({url: '/bienvenue', redir: '/welcome'});

Router.buildroute({url: '/home', redir: '/w'});
Router.buildroute({url: '/h', redir: '/w'});
Router.buildroute({url: '/my', redir: '/w'});
Router.buildroute({url: '/casa', redir: '/w'});
Router.buildroute({url: '/maison', redir: '/w'});
Router.buildroute({url: '/accueil', redir: '/welcome'});
Router.buildroute({url: '/sweethome', redir: '/w'});
Router.buildroute({url: '/coucou', redir: '/welcome'});
Router.buildroute({url: '/secret', redir: '/w'});


const workspacesImports = {
	client: async function(){
		//console.log("LOAD workspaces imports");
		await Promise.all([
			Locale.addSource('workspace'),

			import('/imports/workspace/client/'),
			import('/imports/workspace/client/methodsWorkspaces.js'),
			import('/imports/workspace/workspaceIconSlingshot.js'),
		]);
	},
	server: async function(){
		await Promise.all([
			import('/imports/workspace/server/workspacePublications.js'),
			import('/imports/workspace/server/methodsWorkspaces.js'),

			// Locale.addSource('workspace'); -> loaded on main Locale def
			import('/imports/workspace/workspaceIconSlingshot.js'),
		]);
	}
};

async function titleFromWorkspace(){
	const { Workspaces } = await import('/imports/database/collections/workspaces.js');
	const ws = Workspaces.findFromUrlId(Router.getParam('wsUrlId'), {fields: {name: 1}});
	if(ws && ws.name)
		return Locale.translate(Router.getComputeRouteNameKey(), {workspace_name: ws.name});
}

Router.buildroute({
	url: '/w/',
  name: 'workspaces',
  template: 'workspaces',
	imports: workspacesImports
});

Router.buildroute({
	url: '/a/',
	name: 'apps',
	template: 'workspaces',
	imports: workspacesImports
});


Router.buildroute({url:'/o/:wsUrlId', redir:'/w/:wsUrlId'});
Router.buildroute({
	url: '/w/:wsUrlId',
  name: 'vieworg',
  template: 'workspaces',
  title: titleFromWorkspace,
	imports: workspacesImports
});

Router.buildroute({ url:'/o/', redir:'/w/'});

Router.buildroute({ url:'/w/w/open', redir:'/w/open'});
// https://simitless.com/en/w/w/open -> weird redirect bug

Router.buildroute({url:'/w/:wsUrlId/edit', redir:'/w/:wsUrlId/?edit=workspace'});
// Router.buildroute({
// 	url: '/w/:wsUrlId/edit',
//   name: 'editworkspace',
//   template: 'workspaces',
//   title: titleFromWorkspace,
// 	workspacesImports
// });

Router.buildroute({url:'/w/:wsUrlId/billing', redir:'/w/:wsUrlId/?edit=workspace.plan'});
Router.buildroute({url:'/w/:wsUrlId/plan', redir:'/w/:wsUrlId/?edit=workspace.plan'});
// Router.buildroute({
// 	url: '/w/:wsUrlId/plan',
//   name: 'orgbilling',
//   template: 'workspaces',
//   title: titleFromWorkspace,
// 	workspacesImports
// });

Router.buildroute({url:'/w/:wsUrlId/selling', redir:'/w/:wsUrlId/?edit=workspace.selling'});
// Router.buildroute({
// 	url: '/w/:wsUrlId/selling',
//   name: 'workspaceselling',
//   template: 'workspaces',
//   title: titleFromWorkspace,
// 	workspacesImports
// });

Router.buildroute({url:'/w/:wsUrlId/users', redir:'/w/:wsUrlId/?edit=workspace.users'});
// Router.buildroute({
// 	url: '/w/:wsUrlId/users',
//   name: 'orgusers',
//   template: 'workspaces',
//   title: titleFromWorkspace,
// 	workspacesImports
// });

// Router.buildroute({
// 	url: '/w/:wsUrlId/history',
//   name: 'orghistory',
//   template: 'workspaces',
// 	 title: titleFromWorkspace
// });

const appModelImports = {
	client: async function(){
		await import('/imports/workspace/models/client/appModelSearch.js');
	},
	server: async function(){
		await import('/imports/workspace/models/server/appModelSearch.js');

		await import('/imports/workspace/models/server/methodsDataModel.js');
		await import('/imports/workspace/models/server/methodsDataModelEdit.js');
	}
};

Router.buildroute({
	url: '/w/:wsUrlId/template',
	name: 'app.create.ws.template',
	template: 'appModelSearch',
	title: titleFromWorkspace,
	imports: appModelImports,
});

Router.buildroute({
	url: '/a/:appUrlId/template',
	name: 'app.edit.template',
	template: 'appModelSearch',
	title: Router.helpers.titleFromApp,
	imports: appModelImports,
});

Router.buildroute({
	url: '/templates',
	name: 'app.create.blank.template',
	template: 'appModelSearch',
	title: Router.helpers.titleFromApp,
	imports: appModelImports,
});

Router.buildroute({url: '/template', redir: '/templates'});
