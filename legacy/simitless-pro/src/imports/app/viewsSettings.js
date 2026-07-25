import { Meteor } from 'meteor/meteor';
import { Dashboards } from '/imports/database/collections/dashboards.js';

export const AppViewsConfig = { // import { AppViewsConfig } from '/imports/app/viewsSettings.js';
  views: [
    {	code:"lists", 	name:"view_name_lists", 	template: "listsInBoxes",  		icon:`//${Meteor.settings.public.servers.assets}/img/views/lists.png`	},
    {	code:"sun", 		name:"view_name_sun", 		template: "sunView",			  	icon:`//${Meteor.settings.public.servers.assets}/img/views/sun.png`		},
    {	code:"mobile", 	name:"view_name_mobile", 	template: "mobileView",	  		icon:`//${Meteor.settings.public.servers.assets}/img/views/mobile.png`	},
    {	code:"data", 		name:"view_name_data", 		template: "dataMainView",  		icon:`//${Meteor.settings.public.servers.assets}/img/views/data.png`, 	generateDefaultOption: function(app){ if(app && app.datatypes && app.datatypes.length >0) return {typeId: app.datatypes[0]}; },  	available: function(app){ return app && app.datatypes && app.datatypes.length > 0; },		},
    {	code:"type", 		name:"view_name_type", 		template: "typeMainView",  		icon:`//${Meteor.settings.public.servers.assets}/img/views/type.png`, 	generateDefaultOption: function(app){ if(app && app.datatypes && app.datatypes.length >0) return {typeId: app.datatypes[0]}; },  	available: function(app){ return app && app.datatypes && app.datatypes.length > 0; },		},
    {	code:"dash", 		name:"view_name_dash", 		template: "dashMainView",			icon:`//${Meteor.settings.public.servers.assets}/img/views/dash2.png`,		 	generateDefaultOption: function(app){ const dash = Dashboards.findOne({appId: app._id}); if(dash) return {dashId: dash._id}; },  	available: function(app){ return Dashboards.find({appId: app._id}).count() > 0; }, },
    {	code:"puzzle", 	name:"view_name_puzzle", 	template: "puzzleView",  			icon:`//${Meteor.settings.public.servers.assets}/img/views/puzzle.png`, 		generateDefaultOption: function(app){ return {views: []}; }, available: function(app){ return (app.view.code != "puzzle") && ((app && app.datatypes && app.datatypes.length > 0) || (Dashboards.find({appId: app._id}).count() > 0)); },		},
    {	code:"tab", 	  name:"view_name_tab", 	  template: "tabView",  			  icon:`//${Meteor.settings.public.servers.assets}/img/views/tab.png`, 		generateDefaultOption: function(app){ return {views: []}; }, available: function(app){ return (app.view.code != "tab") && ((app && app.datatypes && app.datatypes.length > 0) || (Dashboards.find({appId: app._id}).count() > 0)); },		},
    {	code:"accordion", name:"view_name_accordion", 	template: "accordionView",  			icon:`//${Meteor.settings.public.servers.assets}/img/views/accordion.png`, 		generateDefaultOption: function(app){ return {views: []}; }, available: function(app){ return (app.view.code != "accordion") && ((app && app.datatypes && app.datatypes.length > 0) || (Dashboards.find({appId: app._id}).count() > 0)); },		},
    {	code:"buttons", name:"view_name_buttons", template: "buttonsView",  		icon:`//${Meteor.settings.public.servers.assets}/img/views/buttons.png`, 		generateDefaultOption: function(app){ return {views: []}; }, available: function(app){ return (app.view.code != "buttons") && ((app && app.datatypes && app.datatypes.length > 0) || (Dashboards.find({appId: app._id}).count() > 0)); },		},
  ],
  getView: function(code){
    return _.findWhere(this.views, { code: code });
  },
};

if(Meteor.isClient){
  Template.registerHelper("AppViewsConfig", function(){
    return AppViewsConfig;
  });
}
