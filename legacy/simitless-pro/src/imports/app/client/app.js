import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { Tours } from '/imports/app/tools/client/tours/';
import { Workflows } from '/imports/database/collections/workflows.js';
import { Types } from '/imports/database/collections/types.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { AppViewsConfig } from '/imports/app/viewsSettings.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/app/licence/client/licenceSnipet.js';
import '/imports/tools/client/templateImport/';
import './app.html';

//console.log("LOAD app.js");

Template.app.helpers({
  viewContext: function(app){
    const context = {
      app:app,
      dashboards: Dashboards.find({ appId: app._id }, {sort: FilterTools.defaultSortFilter, limit: 5}),
      workflows: Workflows.find({ appId: app._id }),
      viewSettings: app.view,
    };
    SimLog.findIn(app.datatypes);
    context.types = (app.datatypes && app.datatypes.length>0)? Types.find({ _id: { $in: app.datatypes } }, { sort: { order: 1 } }).fetch(): [];

    return context;
  },
});


Template.app.events({
	'click .event_joinApp': function (event, template) {
		stopEvent(event, template, this);
		Meteor.call("requestJoinApplication", template.data.app._id, async (error) => {
			if (!processError(error,5)){
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success( Locale.translate('app_request_sent_to', {name: Locale.field(template.data.app, 'name', template.data.app)}), Locale.translate('app_request_sent'));
      }
		});
	},
});

Template.app.onDestroyed(function(){
  Tours.end("app-model-built");
});
