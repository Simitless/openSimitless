
import { Meteor } from 'meteor/meteor';
import { HistorySessions, UsersHistory } from '/imports/database/collections/usershistory.js';
import moment from 'moment';
// import fs from 'fs';

// const {cleanHistorySessions} = require('/imports/security/accounts/server/historySessionsCleanup.js');

export function cleanHistorySessions(){
	const sinceTime = moment().subtract(2,'month').toISOString();
	const toBeRemoved = HistorySessions.find({$or: [{startTime: {$lt: sinceTime}},{logOutTime: {$lt: sinceTime}},{loginTime: {$lt: sinceTime}}]}).fetch();
	const cleaned = HistorySessions.remove({$or: [{startTime: {$lt: sinceTime}},{logOutTime: {$lt: sinceTime}},{loginTime: {$lt: sinceTime}}]});
	if(cleaned > 0){
		console.log("History Sessions cleanup removed", cleaned, "sessions records over 2 month old.");
		Meteor.call("sendFeedbackEmail", "HISTORY SESSIONS CLEANUP",
		""+cleaned+" history sessions details deleted",
		JSON.stringify(toBeRemoved), function (error, result){if(error)console.error(error)});
	}
}

SyncedCron.add({
	name: 'Delete historySessions records that are over two month old',
	schedule: function (parser) {
		return parser.text('at 04:22 am');
	},
	job: cleanHistorySessions
});



// manual cleanup
// ss(()=>{
// 	const { HistorySessions, UsersHistory } = require('/imports/database/collections/usershistory.js');
//   const moment = require('moment');
// 	const sinceTime = moment().subtract(2,'month').toISOString();
// 	const toBeRemoved = HistorySessions.find({$or: [{startTime: {$lt: sinceTime}},{logOutTime: {$lt: sinceTime}},{loginTime: {$lt: sinceTime}}]}).fetch();
// 	const cleaned = HistorySessions.remove({$or: [{startTime: {$lt: sinceTime}},{logOutTime: {$lt: sinceTime}},{loginTime: {$lt: sinceTime}}]});
// 	if(cleaned > 0){
// 		console.log("History Sessions cleanup removed", cleaned, "sessions records over 2 month old.");
// 		Meteor.call("sendFeedbackEmail", "HISTORY SESSIONS CLEANUP",
// 		""+cleaned+" history sessions details deleted",
// 		JSON.stringify(toBeRemoved), function (error, result){if(error)console.error(error)});
// 	}
// })
// // manual list
// ss(()=>{
// 	const { HistorySessions, UsersHistory } = require('/imports/database/collections/usershistory.js');
//   const moment = require('moment');
// 	const sinceTime = moment().subtract(1,'year').toISOString();
//   console.log(HistorySessions.find({$or: [{startTime: {$lt: sinceTime}},{logOutTime: {$lt: sinceTime}},{loginTime: {$lt: sinceTime}}]}).fetch());
// })

// // manual export
// ss(()=>{
//  const fs = require('fs');
//  const { HistorySessions, UsersHistory } = require('/imports/database/collections/usershistory.js');
//  const moment = require('moment');
//  const sinceTime = moment().subtract(1,'month').toISOString();
//  const toBeRemoved = HistorySessions.find({$or: [{startTime: {$lt: sinceTime}},{logOutTime: {$lt: sinceTime}},{loginTime: {$lt: sinceTime}}]}).fetch();
//  const filename = process.cwd()+"\\historySessions_"+sinceTime+'.json';
//  console.log("History sessions data backed up to ", filename);
//  fs.writeFileSync(filename, JSON.stringify(toBeRemoved));
// });
