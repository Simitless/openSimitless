import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Types } from '/imports/database/collections/types.js';
import { tableOnCreated, tableHelpers, tableEvents, tableBulkSelectEvents } from '../table/table.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import '/imports/data/input/client/actions/bulkSelectControls.js';
import '../table/table.js';
import './tableh.html';
import '/imports/style/delay.css';

//console.log("LOAD tableh.js");

Template.tableh.onCreated(tableOnCreated);
Template.tableh.helpers(tableHelpers);
Template.tableh.events(tableEvents);

Template.tablehBulkSelectHeader.events(tableBulkSelectEvents);
