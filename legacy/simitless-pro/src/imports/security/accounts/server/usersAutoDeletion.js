import { Meteor } from 'meteor/meteor';
import { SyncedCron } from 'meteor/littledata:synced-cron';
import { Mailer } from '/imports/emails/server/mailer.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { SimLog } from '/imports/tools/simlog.js';
import moment from 'moment';

////// TO RUN MANUALLY, WITH SERVER-CODE ENABLED
// ss(()=>{var {deleteInactiveGuests, markUsersForDeletion, deleteMarkedInactiveUsers} = require('/imports/security/accounts/server/usersAutoDeletion.js'); deleteInactiveGuests(); markUsersForDeletion(); deleteMarkedInactiveUsers();})

//////////////// DELETE ORPHANNED WORKSPACES AND CONTENT
// ss(async()=>{
// 	const Applications = require('/imports/database/collections/applications.js').Applications;
// 	console.log("number of applications", Applications.find().count());
// 	const Workspaces = require('/imports/database/collections/workspaces.js').Workspaces;
// 	console.log("number of workspaces", Workspaces.find().count());
// 	const wss = _.compact(Workspaces.find({'billing.objUsage': {$gte: 0}}).map((w)=>{
// 		// imports\workspace\client\workspaceFunctions.js
// 		return !Meteor.users.findOne(w.billUsr) && {_id: w._id, billUsr: w.billUsr, user: Meteor.users.findOne(w.billUsr), name: w.name, objUsage: w.billing.objUsage} || null;
// 	}));
// 	console.log(wss.length, JSON.stringify(wss));
// 	const { WorkspaceFunctions } = require('/imports/workspace/server/methodsWorkspaces.js');
// 	const orph = []
// 	for (let i = 0; i < wss.length; i++) {
// 		console.log("DELETING ORPHANNED WORKSPACE ", i, wss.length);
// 		const wd = wss[i]
// 		orph.push({id: wd._id, del: await WorkspaceFunctions.deleteWorkspace(null, wd.billUsr, wd._id)});
// 	}
// 	console.log("deleting orphan workspaces", orph.length, JSON.stringify(orph));
// });
//
//////////////////// TEST DELETE WORKSPACE
// ss(async ()=>{
// 	const { WorkspaceFunctions } = require('/imports/workspace/server/methodsWorkspaces.js');
// 	const wd = {"_id":"RTXCxJTz4FLfn7Yit","billUsr":"GRiGPhhoPuJY3bWpv","objUsage":0};
// 	console.log("DELETE WORKSPACE", JSON.stringify(await WorkspaceFunctions.deleteWorkspace(null, wd.billUsr, wd._id)));
// });
//
//////////////// COUNT WORKSPACES AND APPLICATIONS
// ss(()=>{
// 		const Applications = require('/imports/database/collections/applications.js').Applications; //641 -> 190
// 		console.log("number of applications", Applications.find().count());
// 		const Workspaces = require('/imports/database/collections/workspaces.js').Workspaces; //490 -> 42
// 		console.log("number of workspaces", Workspaces.find().count());
// });

// var {deleteInactiveGuests, markUsersForDeletion, deleteMarkedInactiveUsers} = require('/imports/security/accounts/server/usersAutoDeletion.js');

export async function deleteInactiveGuests() {
	const users = Meteor.users.find({username: {$exists: false}, "profile.name": {$exists: false}, "status.online": false,
		"status.lastLogin.date":  { $lt: new Date(moment().subtract(3,'days').startOf('day'))}
	}, {fields: {_id: 1}}).map(function(u){ return u._id});
	if(users.length > 0){
		let countDel = 0;
		try{
			console.log("CLEAN UP OLD USERS", users);
			SimLog.findIn(users);
			const workspaces = Workspaces.find({billUsr: {$in: users}},{fields:{_id: 1, billUsr: 1, name: 1, urlid: 1}}).fetch();
			for(let ws of workspaces){
				try{
					console.log("CLEAN UP DELETE WORKSPACE", ws._id);
					console.log("DELETED", await WorkspaceFunctions.deleteWorkspace(null, ws.billUsr, ws._id));
				}catch(error){
					console.warn("ERROR DELETING WORKSPACE", JSON.stringify(error));
				}
			}

			for (let userId of users) {
				Meteor.users.remove(userId);
				countDel++;
			}

			Meteor.call("sendFeedbackEmail", "INACTIVE GUESTS CLEANUP",
				""+users.length+" guests accounts deleted",
				"The following guests and workspaces have been deleted: "+JSON.stringify({users, workspaces}), function (error, result){if(error)console.error(error)});

			console.log("OLD GUESTS CLEANED UP", countDel, "out of", users.length);

			console.log("DELETE INACTIVE GUESTS", Meteor.users.remove({username: {$exists: false}, "profile.name": {$exists: false}, "status.online": false, roles: {$exists: false}, rolesGroup: {$exists: false}}));
		}catch(error){
			if(error){
				console.warn("ERROR DELETING OLD GUESTS", JSON.stringify({error, users}));
			}
		}
	}else{
		console.log("CHECKED GUESTS CLEAN UP, NONE TO DELETE");
	}
}

SyncedCron.add({
	name: 'Delete inactive guest users',
	schedule: function (parser) {
		return parser.text('every 6 hours');
	},
	job: deleteInactiveGuests
});

export function markUsersForDeletion() {
	const checkWhen = new Date(moment().subtract(10,'month').startOf('day'));
	const users = Meteor.users.find({
		"status.online": false,
		"$or": [
			{
				"status.lastLogin.date":  { $lt: checkWhen }
			},
			{
				// never logged in again after subscription and subscribed more than 10 month ago
				"$or": [
					{"status.lastLogin": {$exists: false}},
					{"status.lastLogin.date": null},
				],
				"createdAt":  { $lt: checkWhen }
			},
		],
		"emails.0.address": {$ne: "admin@simitless.com"},
		undeletable: {$exists: false},
		markDel: {$exists: false}
	}, {fields: {_id: 1}}).map(function(u){ return u._id});
	if(users.length > 0){
		try{
			console.log("MARK OLD USERS", users);
			SimLog.findIn(users);
			const when = moment().add(2,'month').startOf('day').toISOString();
			Workspaces.update({billUsr: {$in: users}}, {$set: {markDel: when}}, {multi: true});
			Meteor.users.update({_id: {$in: users}}, {$set: {markDel: when}}, {multi: true});

			for (let userId of users) {
				Mailer.adminSendMail("accountMarked", {userId});
			}
		}catch(error){
			if(error){
				console.warn("ERROR MARKING OLD USERS", JSON.stringify(error));
			}
		}
	}else{
		console.log("CHECKED USERS TO MARK FOR DELETION, NONE");
	}
}

SyncedCron.add({
	name: 'Mark for deletion',
	schedule: function (parser) {
		return parser.text('at 02:15 am');
	},
	job: markUsersForDeletion
});

export async function deleteMarkedInactiveUsers() {
	const when = moment().startOf('day').toISOString();
	const reporting = {
		users: Meteor.users.find({markDel: { $lt: when}, undeletable: {$exists: false}}).fetch(),
		workspaces: Workspaces.find({markDel: { $lt: when}, undeletable: {$exists: false}}, {fields: {_id: 1, billUsr: 1, markDel: 1, undeletable: 1}}).fetch(),
	};
	const users = reporting.users.map(function(u){ return u._id});
	if(users.length > 0){
		try{
			console.log("CLEAN UP OLD USERS", users);
			for(let ws of reporting.workspaces){
				try{
					console.log("CLEAN UP DELETE WORKSPACE", ws._id);
					console.log("DELETED", await WorkspaceFunctions.deleteWorkspace(null, ws.billUsr, ws._id));
				}catch(error){
					console.warn("ERROR DELETING WORKSPACE", JSON.stringify(error));
				}
			}

			let countDel = 0;
			try{
				SimLog.findIn(users);
				console.log("CLEAN UP DELETE USERS", users);
				for (let userId of users) {
					Meteor.users.remove(userId);
					countDel++;
				}

			}catch(error){
				console.warn("ERROR DELETING USERS", JSON.stringify(error));
			}
			console.log("OLD USERS CLEANED UP", countDel, "out of", users.length, "marked for deletion");

			try{
				Meteor.call("sendFeedbackEmail", "INACTIVE USER CLEANUP",
					""+reporting.users.length+" inactive users deleted "+reporting.workspaces.length+" workspaces",
					"The following users and workspaces have been deleted: "+JSON.stringify(reporting), function (error, result){if(error)console.error(error)});
			}catch(error){
				console.warn("ERROR SENDING REPORT EMAIL AFTER DELETING OLD USERS", JSON.stringify(error));
			}
		}catch(error){
			if(error){
				console.warn("ERROR DELETING OLD USERS", JSON.stringify(error));
			}
		}
	}else{
		console.log("CHECKED DELETING USERS MARKED, NONE", when);
	}
};

SyncedCron.add({
	name: 'Delete inactive users',
	schedule: function (parser) {
		return parser.text('at 02:35 am');
	},
	job: deleteMarkedInactiveUsers
});

// Meteor.users.update({_id: 'uJ7iZm7vhDQf68xcE'},{$set: {"status.lastLogin.date": new Date(moment().subtract(4,'days').startOf('day'))}});
// Meteor.users.find({emails: {$exists: false}, "status.online": false, "status.lastLogin.date":{$lt: new Date(moment().subtract(3,'days').startOf('day'))}}, {fields: {_id: 1}})
// SyncedCron._entries['Delete inactive guest users'].job()
