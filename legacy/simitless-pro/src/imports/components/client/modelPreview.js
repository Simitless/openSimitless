import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Session } from 'meteor/session'
import { Applications } from '/imports/database/collections/applications.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import rwindow from '/imports/tools/client/rwindow.js';
// import '/imports/workspace/models/client/appModelSearch.js';
import '/imports/workspace/models/client/appModelPanel.js';
import '/imports/workspace/models/client/modelWelcomeIntro.js';
import '/imports/workspace/models/client/useModelButton.js';
import './modelPreview.html';
import './modelPreview.css';
import '/imports/style/delay.css';

//console.log("LOAD modelPreview.js");

Template.modelPreview.onCreated(function(){
	this.previewModel = new ReactiveVar(false); //TODO infer from URL params
  this.showBox = new ReactiveVar(true);

	this.autorun(() => {
	  this.showBox.set(rwindow.screen('gte','small'));
	});

	this.autorun(() => {
		const urlid = Router.getParam("appUrlId");
	  if(urlid){
			const app = Applications.findFromUrlId(urlid);
			this.previewModel.set(!!(app && app.model));
		}else{
      this.previewModel.set(false);
    }
	});
});

Template.modelPreview.events({
  'click .event_toggleHideDescription': function(event, template){
    stopEvent(event, template, this);
    template.showBox.toggle();
  }
});
