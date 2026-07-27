import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import '/imports/tools/client/templateImport/';
import './welcomeLoader.html';

//console.log("LOAD welcomeLoader.js");

Template.welcomeLoader.onRendered(async function(){

});
