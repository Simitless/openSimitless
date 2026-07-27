import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import '/imports/workspace/models/client/useModelButton.js';
// import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { Quotas } from '/imports/tools/quotas/';
import { Applications } from '/imports/database/collections/applications.js';
// import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
// import delay from '/imports/tools/delay.js';
import './appModelPanel.html';
import './appModelSearch.css';
import '/imports/style/imageEffects.css';
import '/imports/style/tiled-wall.css';

//
// Template.appModelPanel.onRendered(function () {
//   Meteor.setTimeout(()=>{
//     this.$('[data-toggle="popover"]').popover();
//   }, 3000);
// });


Template.appModelPanel.events({
  'click .event_openInfoPopup': async function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({info: 'on'});
  },
});
