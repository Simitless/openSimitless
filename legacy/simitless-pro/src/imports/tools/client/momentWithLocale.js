

import moment from 'moment';
import { Locale } from '/imports/locales/';
import { Template } from 'meteor/templating';

// console.log("REFRESH LOADING MOMENT LANGUAGE");
Locale.momentLoaded.set(true);

export default moment;

// import moment from '/imports/tools/client/momentWithLocale.js';


if(Meteor.isDevelopment){
  if(!global.DEV) global.DEV = {};
  global.DEV.moment = moment;
}

Template.registerHelper("momentFromNow", function (value) {
  return moment(value).fromNow();
});
