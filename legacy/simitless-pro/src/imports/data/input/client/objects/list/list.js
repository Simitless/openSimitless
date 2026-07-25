import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import Users from '/imports/tools/users.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import './list.html';

//console.log("LOAD list.js");

Template.list.events({
	// panel list events
	'click .event_openDataDetailsPopup': function (event, template) {
		stopEvent(event, template, this);
		goToEditRecord({
			app: template.data.app,
			type: template.data.type,
			dataId: this.data._id,
			mode: Router.getQueryParam('mode') || (template.data.type && template.data.type.popMode) || 'view',
		});
	},
	'click .event_goToTypeEdit': function(event, template){
	  stopEvent(event, template, this);
	  Router.setQueryParam({edit: "type."+template.data.type._id+".details"});
	},
});
