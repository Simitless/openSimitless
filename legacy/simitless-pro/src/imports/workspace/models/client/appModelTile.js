import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
// import { createOrReturnApp } from '/imports/workspace/models/client/createOrReturnApp.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { Quotas } from '/imports/tools/quotas/';
import { Applications } from '/imports/database/collections/applications.js';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import rwindow from '/imports/tools/client/rwindow.js';
import delay from '/imports/tools/delay.js';
import './appModelTile.html';
import './appModelSearch.css';
import '/imports/style/imageEffects.css';
import '/imports/style/tiled-wall.css';


Template.appModelTile.onRendered(function () {
  // Meteor.setTimeout(()=>{
  //   this.$('[data-toggle="popover"]').popover();
  // }, 3000);
});


Template.appModelTile.events({
});
