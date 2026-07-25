import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { scrollTo } from '/imports/tools/client/scroll.js';
import Users from '/imports/tools/users.js';
// import { Applications } from '/imports/database/collections/applications.js';
// import { Types } from '/imports/database/collections/types.js';
import slidePanel from '/imports/tools/client/slidePanel/';
import '/imports/app/client/appaccess.js';
import '/imports/tools/client/templateImport/';
import '/imports/components/client/loadingSentence.js';
import '/imports/components/client/cookieConsent.js';
import './header.js';
import './breadCrumbs.js';
import './footer.js';
import '/imports/style/animate.css';
import './layout.html';
import './layout.css';

//console.log("LOAD layout.js");

const IssueOngoing = new Mongo.Collection('issueOngoing');
if(Meteor.isDevelopment){
	if(!global.DEV) global.DEV = {};
	global.DEV.IssueOngoing = IssueOngoing;
}

Template.layout.onCreated(function(){
	Meteor.subscribeTemplate(this, "loggedUser.basics");
	this.issueOngoing = new ReactiveVar(false);
	this.issueText = new ReactiveVar(false);

	this.subscribe('isIssueOngoing');
	this.autorun(()=>{
		const issue = IssueOngoing.findOne();
		if(issue && issue.status){
			this.issueOngoing.set(true);
			this.issueText.set(_.isString(issue.status) && issue.status || false);
		}else{
			this.issueOngoing.set(false);
			this.issueText.set(null);
		}
	});
});

Template.layout.helpers({
	// CSS class generation for layout template
	classesRolesRights: function(appId){
		if(appId){
			const roles = [];
			const rights = [];
			const user = Meteor.user();
			user.roleGroup && user.roleGroup[appId] && user.roleGroup[appId].forEach((roleGroup)=>{ roles.push('app_rg_'+roleGroup)});
			user.roles && user.roles[appId] && user.roles[appId].forEach((role)=>{ roles.push('app_r_'+role)});

			// if(TYPS){
			// 	TYPS.find({appId: appId, override: true, $or: [{defRights: {$exists: true}}, {defRoleGroup: {$exists: true}}]}, {fields: {_id: 1}}).forEach((type)=>{
			// 		user.roles && user.roles[type._id] && user.roles[type._id].forEach((role)=>{ roles.push('type_r_'+role)});
			// 	});
			// }

			return 'app_'+ appId + ' ' + roles.join(' ') + ' ' + rights.join(' ');
		}else{
			return "";
		}
	},
});

Template.layout.events({
	'click .event_cancelBack': function(event, template){
		stopEvent(event, template, this);
		Router.setQueryParam({back: null, backTitle: null});
	},
	'click .event_reloadBrowser': function(event, template){
		stopEvent(event, template, this);
		template.$('.event_reloadBrowser i').addClass('fa-spin');
		location.reload();
	},
});

//This function is run to determin the size of the window and to appropriate set the class as container or container-fluid
Template.layout.onRendered(function () {
	this.autorun(function(){
		const pos = Router.getQueryParam("pos");
		if(pos){
			scrollToPositionCall(s.startsWith(pos, ".")? pos : "#"+pos);
		}
	});
});


const scrollToPositionCall = _.debounce(function(pos){
	// console.log("SCROLL TO ", pos);
	scrollTo(pos, 100);
}, 200);
