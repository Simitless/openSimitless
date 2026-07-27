import { Meteor } from 'meteor/meteor';
import { SystemRoles } from '/imports/security/systemRoles.js';
import moment from 'moment';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { HistorySessions } from '/imports/database/collections/usershistory.js';
import { Types } from '/imports/database/collections/types.js';
import { ErrorLogs } from '/imports/database/collections/errorlogs.js';
import { WebhooksLogs } from '/imports/database/collections/webhookslogs.js';
import { EmailSent } from '/imports/database/collections/emailsent.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Invoices } from '/imports/database/collections/invoices.js';
import { UserStatus } from '/imports/tools/userStatus/server/';
import { SyncedCron } from 'meteor/littledata:synced-cron';
import { PlatformStats } from '/imports/database/collections/platformstats.js';

// fix date that was not recorded properly
// ss(()=>{
//     moment = require('moment');
//     PlatformStats.find().forEach((ps)=>{
//         console.log(ps._id, ps.day, moment(ps.day+'T12:00:00').add(1,'day').toISOString().split('T')[0]);
//         PlatformStats.update({_id: ps._id}, {$set: {day: moment(ps.day+'T12:00:00').add(1,'day').toISOString().split('T')[0]}});
//     });
// });

// update historical values of new stats
// ss(()=>{
//     const moment = require('moment');
//     PlatformStats.find().forEach((ps)=>{
//         const start = moment(ps.day+'T12:00:00').startOf('day').toISOString();
//         const end = moment(ps.day+'T12:00:00').endOf('day').toISOString();
//         console.log("update stats for new approx historical values", start, end, ps._id, ps.day);
//         PlatformStats.update({_id: ps._id, newUsers: {$exists: false}}, {$set: {
//           newUsers: Meteor.users.find({$and: [{'createdAt': {$gte: new Date(start)}}, {'createdAt': {$lt: new Date(end)}}]}, {fields: { _id: 1} }).count(),
//           newRegUsrs: Meteor.users.find({username: {$exists: true}, $and: [{'createdAt': {$gte: new Date(start)}}, {'createdAt': {$lt: new Date(end)}}]}, {fields: { _id: 1} }).count(),
//           newGuests: Meteor.users.find({username: {$exists: false}, $and: [{'createdAt': {$gte: new Date(start)}}, {'createdAt': {$lt: new Date(end)}}]}, {fields: { _id: 1} }).count(),
//           newApps: Applications.find({$and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}, {fields: { _id: 1} }).count(),
//           newTypeModels: Types.find({model: true, $and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}, {fields: { _id: 1}}).count(),
//           newAppModels: Applications.find({model: true, $and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}, {fields: { _id: 1} }).count()
//         }});
//     });
// });

// import { computeStatsForDay } from '/imports/admin/server/statsGenerator.js';
export function computeStatsForDay(isoDate){
  const start = moment(isoDate).startOf('day').toISOString();
  const end = moment(isoDate).endOf('day').toISOString();
  const now = new Date().toISOString();

  return {
    day: moment(start).add(12, 'hours').toISOString().split('T')[0], // avoid date showing as the day before as start of day is likely 23:00 the day before compared with UTC
    on: now, // save the time of generation just in case

    users: Meteor.users.find({}, {fields: { _id: 1} }).count(),
    newUsers: Meteor.users.find({$and: [{'createdAt': {$gte: new Date(start)}}, {'createdAt': {$lt: new Date(end)}}]}, {fields: { _id: 1} }).count(),
    regUsrs: Meteor.users.find({username: {$exists: true}}, {fields: { _id: 1} }).count(),
    newRegUsrs: Meteor.users.find({username: {$exists: true}, $and: [{'createdAt': {$gte: new Date(start)}}, {'createdAt': {$lt: new Date(end)}}]}, {fields: { _id: 1} }).count(),
    guests: Meteor.users.find({username: {$exists: false}}, {fields: { _id: 1} }).count(),
    newGuests: Meteor.users.find({username: {$exists: false}, $and: [{'createdAt': {$gte: new Date(start)}}, {'createdAt': {$lt: new Date(end)}}]}, {fields: { _id: 1} }).count(),
    apps: Applications.find({}, {fields: { _id: 1} }).count(),
    newApps: Applications.find({$and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}, {fields: { _id: 1} }).count(),
    typeModels: Types.find({model: true}, {fields: { _id: 1}}).count(),
    newTypeModels: Types.find({model: true, $and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}, {fields: { _id: 1}}).count(),
    appModels: Applications.find({model: true}, {fields: { _id: 1} }).count(),
    newAppModels: Applications.find({model: true, $and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}, {fields: { _id: 1} }).count(),

    errors: ErrorLogs.find({$and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}).count(),
    webhooks: WebhooksLogs.find({$and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}).count(),
    history: HistorySessions.find({$and: [{'startTime': {$gte: start}}, {'startTime': {$lt: end}}]}).count(),
    historyRegistered: HistorySessions.find({$and: [{'startTime': {$gte: start}}, {'startTime': {$lt: end}}, {"user.username": {$exists: true}}]}).count(),
    historyGuests: HistorySessions.find({$and: [{'startTime': {$gte: start}}, {'startTime': {$lt: end}}, {"user.username": {$exists: false}}]}).count(),
    emailSent: EmailSent.find({$and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}).count(),
    invoices: Invoices.find({$and: [{'on': {$gte: start}}, {'on': {$lt: end}}]}).count(),
  };
}



SyncedCron.add({
	name: 'Save day stats',
	schedule: function(parser){
		return parser.text('at 00:01 am');
	},
	job: function saveStatsOfYesterday(){
    PlatformStats.insert(computeStatsForDay(moment().subtract(1, 'day').toISOString()));
  }
});

Meteor.methods({
	computeStatsForDay: function(isoDate){
    SimLog.path( {isoDate});
		check(isoDate, String);

		if(SystemRoles.isInSystemRole(Meteor.userId(), 'simitless-stats')){
			return computeStatsForDay(isoDate);
		}
	}
});


// was used once, only to catch up, don't generate again
// Meteor.startup(function(){
//   if(!PlatformStats.findOne()){// there are no stats in the platform
//     const day = moment();
//     for (let i = 0; i < 365*5; i++) { // generate 5 year worth of stats
//       const dayISO = day.subtract('1', 'days').startOf('day').toISOString();
//       const postGenStats = computeStatsForDay(dayISO);
//
//       // delete meaningless stats back in history
//       delete postGenStats.apps;
//       delete postGenStats.users;
//       delete postGenStats.regUsrs;
//       delete postGenStats.guests;
//       delete postGenStats.typeModels;
//       delete postGenStats.appModels;
//       postGenStats.backGen = true;
//
//       console.log(dayISO, postGenStats, PlatformStats.insert(postGenStats));
//     }
//   }
// });
