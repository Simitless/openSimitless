import { Template } from 'meteor/templating';
import { Applications } from '/imports/database/collections/applications.js';
import './appColors.html';
import { defineAppColors } from '/imports/components/client/appColorsDefinition.js';

//console.log("LOAD appColors.js");

Template.appColors.helpers({
  definePrimaries: defineAppColors,
});
