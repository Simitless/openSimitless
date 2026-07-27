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
import { PlatformStats } from '/imports/database/collections/platformstats.js';
import { Prospects } from '/imports/database/collections/prospects.js';
import { UsersActions } from '/imports/database/collections/usersActions.js';
import { Invoices } from '/imports/database/collections/invoices.js';
import { UserStatus } from '/imports/tools/userStatus/server/';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD adminPublications.js");

Meteor.publishComposite("admin-apps-base", function(publicationId, skip, limit, search, sort){
	SimLog.publish(this, {skip, limit});
	check(publicationId, String);
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));

	//Transform function adds publicationId
	const addPubId = function(doc){
		doc[publicationId] = true;
		return doc;
	}
	try{
		if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-org"])){
			const publication = this;
			const observer = Applications.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { on: -1 }, fields: { _id: 1, icon: 1, urlid: 1, orgId: 1, by: 1, on: 1, open: 1, listed: 1, nobread: 1, market: 1, passProtect: 1, passNoCase: 1, requireName: 1, optionalName: 1, requireEmail: 1, optionalEmail: 1, requirePhone: 1, optionalPhone: 1, addToWorkspace: 1, passHint: 1, nofoot: 1, greyhead: 1, wl: 1, color: 1, hasSmtp:1, scss: 1, css: 1,  showSale: 1, showWf:1, showViz: 1, suggest: 1, lang: 1, langs: 1, i18n: 1} }).observe({
				added: (document) => {
					// console.log("DOCUMENT ADDED", _.pick(document,'mod'))
					publication.added('applications', document._id, addPubId(document));
				},
				changed: (newDocument, oldDocument) => {
					publication.changed('applications', oldDocument._id, addPubId(newDocument));
				},
				removed: (document) => {
					publication.removed('applications', document._id);
				}
			});

			this.onStop(function(){
				observer.stop();
			});
		}

		this.ready();
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});


Meteor.publishComposite("admin-apps", function(skip, limit, search, sort){
	SimLog.publish(this, {skip, limit});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));

	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-org"])){
		return {
			find: function() {
				check(arguments, [Match.Any]);
				return Applications.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { on: -1 }, fields: { _id: 1, orgId: 1} });
			},
			children: [
				{
					find: function(app) {
						check(app, Match.ObjectIncluding({orgId: Match.DocumentId}));
						return Workspaces.find({_id: app.orgId}, { fields: { _id: 1, name: 1, lang :1, on: 1, icon: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, appIds: 1, billUsr: 1, residence: 1, address: 1, newBilling: 1, billing: 1, on: 1, wl: 1, markDel: 1 } });
					},
					children: [
						{
							find: function(ws) {
								check(ws, Match.ObjectIncluding({billUsr: Match.DocumentId}));
								return Meteor.users.find({_id: ws.billUsr}, { fields: { _id: 1, username: 1, profile: 1, emails: 1 } });
							},
						},
					]
				},
			]
		}
	}
});

Meteor.publish("admin-apps-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-revenue"])){
		return new Counter("admin-apps-count", Applications.find((search && {$text: {$search: search}}) || {}, {fields: { _id: 1} }));
	}
	this.ready();
});


Meteor.publish("admin-models-type", function (publicationId, skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(publicationId, String);
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));

	if(SystemRoles.isInSystemRole(this.userId, 'simitless-datamodels')){
		//Transform function adds publicationId
		const addPubId = function(doc){
			doc[publicationId] = true;
			return doc;
		}

		const observer = Types.find((search && {$text: {$search: search}, model: true}) || {model: true}, {skip, limit, sort: sort || { modelUse: -1 }, fields: { _id: 1, appId: 1, as: 1, defVal: 1, i18n: 1, on: 1, opts: 1, i18n: 1, model: 1, modelUse: 1} }).observe({
			added: (doc) => {
				this.added('types', doc._id, addPubId(doc));
			},
			changed: (ndoc, doc) => {
				this.changed('types', doc._id, addPubId(ndoc));
			},
			removed: (doc) => {
				this.removed('types', doc._id);
			}
		});

		this.onStop(function(){
			observer.stop();
		});

	}
	this.ready();
});

Meteor.publish("admin-models-type-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-datamodels')){
		return new Counter("admin-models-type-count", Types.find((search && {$text: {$search: search}, model: true}) || {model: true}, {fields: { _id: 1} }));
	}else	this.ready();
});

Meteor.publish("admin-models-app", function (publicationId, skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(publicationId, String);
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-datamodels')){

		//Transform function adds publicationId
		const addPubId = function(doc){
			doc[publicationId] = true;
			return doc;
		}

		const observer = Applications.find((search && {$text: {$search: search}, model: true}) || {model: true}, {skip, limit, sort: sort || { modelUse: -1 }, fields: { _id: 1, urlid: 1, appId: 1, as: 1, defVal: 1, i18n: 1, on: 1, opts: 1, i18n: 1, model: 1, modelUse: 1} }).observe({
			added: (doc) => {
				this.added('applications', doc._id, addPubId(doc));
			},
			changed: (ndoc, doc) => {
				this.changed('applications', doc._id, addPubId(ndoc));
			},
			removed: (doc) => {
				this.removed('applications', doc._id);
			}
		});

		this.onStop(function(){
			observer.stop();
		});
	}
	this.ready();
});

Meteor.publish("admin-models-app-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-datamodels'))
		return new Counter("admin-models-app-count", Applications.find((search && {$text: {$search: search}, model: true}) || {model: true}, {fields: { _id: 1} }));
	this.ready();
});

Meteor.publish("admin-system-userrights", function (showAll) {
	SimLog.publish(this, {showAll});
	check(showAll, Boolean);
	if (SystemRoles.isInSystemRole(this.userId, ["simitless-rights"])){
		if(showAll){
			return Meteor.users.find({ $or: [{ 'emails.address': { $regex: "@simitless.com", $options: 'i' } }, { "roles.simitless": { $exists: true } }] });
		}else{
			return Meteor.users.find({ 'emails.address': { $regex: "@simitless.com", $options: 'i' } } );
		}
	}
	this.ready();
});

Meteor.publish("admin-errors", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-errors')){
		return ErrorLogs.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { on: -1 } });
	}
	this.ready();
});

Meteor.publish("admin-errors-count", function (search) {
	SimLog.publish(this, {search});;
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-errors')){
		return new Counter("admin-errors-count", ErrorLogs.find((search && {$text: {$search: search}}) || {}));
	}
	this.ready();
});

Meteor.publish("admin-webhooks", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-webhooks')){
		return WebhooksLogs.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { date: -1 } });
	}
	this.ready();
});

Meteor.publish("admin-webhooks-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-webhooks')){
		return new Counter("admin-webhooks-count", WebhooksLogs.find((search && {$text: {$search: search}}) || {}));
	}
	this.ready();
});

Meteor.publish("admin-daystats", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-stats')){
		return PlatformStats.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { day: -1 } });
	}
	this.ready();
});

Meteor.publish("admin-daystats-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-stats')){
		return new Counter("admin-daystats-count", PlatformStats.find((search && {$text: {$search: search}}) || {}));
	}
	this.ready();
});

Meteor.publishComposite("admin-prospects", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));

	if(SystemRoles.isInSystemRole(this.userId, 'simitless-prospects')){
		return {
			find: function() {
				check(arguments, [Match.Any]);
				return Prospects.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { on: -1 } });
			},
			children: [
				{
					find: function(prospect) {
						check(prospect, Match.ObjectIncluding({_id: Match.DocumentId}));
						return Meteor.users.find({_id: prospect.user}, { fields: { _id: 1, profile: 1, username: 1 } });
					},
				},
				{
					find: function(prospect) {
						check(prospect, Match.ObjectIncluding({_id: Match.DocumentId}));
						return Meteor.users.find({_id: prospect.by}, { fields: { _id: 1, profile: 1, username: 1 } });
					},
				},
				{
					find: function(prospect) {
						check(prospect, Match.ObjectIncluding({_id: Match.DocumentId}));
						return Products.find({_id: prospect.plan}, { fields: { _id: 1, appId: 1, orgId: 1, type: 1, avail: 1, on: 1, by: 1, mod: 1, modby: 1, name: 1, statement_descriptor: 1, name: 1, i18n: 1 } });
					},
				},
				{
					find: function(prospect) {
						check(prospect, Match.ObjectIncluding({_id: Match.DocumentId}));
						if(prospect.currentApp){
							return Applications.find({_id: prospect.appId}, {fields: {_id: 1, i18n: 1, orgId: 1}});
						}
					},
					children: [
						{
							find: function(app) {
								check(app, Match.ObjectIncluding({orgId: Match.DocumentId}));
								return Workspaces.find({_id: app.orgId}, { fields: { _id: 1, name: 1, lang :1, on: 1, icon: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, appIds: 1, billUsr: 1, residence: 1, address: 1, newBilling: 1, billing: 1, on: 1, wl: 1, markDel: 1 } });
							},
						},
					]
				},
			]
		}
	}else{
		console.log("NO ACCESS TO PROSPECTS");
	}
	this.ready();
});

Meteor.publish("admin-prospects-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-prospects')){
		return new Counter("admin-prospects-count", Prospects.find((search && {$text: {$search: search}}) || {}));
	}
	this.ready();
});

Meteor.publish("admin-usersactions", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-prospects'))
		return UsersActions.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { on: 1 } });
	this.ready();
});

Meteor.publish("admin-usersactions-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-prospects'))
		return new Counter("admin-usersactions-count", UsersActions.find((search && {$text: {$search: search}}) || {}));
	this.ready();
});

Meteor.publish("admin-historySessions", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-history'))
		return HistorySessions.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { logOutTime: 1 } });
	this.ready();
});

Meteor.publish("admin-historySessions-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-history'))
		return new Counter("admin-historySessions-count", HistorySessions.find((search && {$text: {$search: search}}) || {}));
	this.ready();
});

Meteor.publish("admin-emailSent", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-mailing'))
		return EmailSent.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { on: -1 } });
	this.ready();
});

Meteor.publish("admin-emailSent-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-mailing'))
		return new Counter("admin-emailSent-count", EmailSent.find((search && {$text: {$search: search}}) || {}));
	this.ready();
});

Meteor.publish("admin-historySessions-days-count", function (counterName, daysLength, offsetDays) {
	SimLog.publish(this, {counterName, daysLength, offsetDays});
	check(counterName, String);
	check(daysLength, Number);
	check(offsetDays, Number);
	if(SystemRoles.isInSystemRole(this.userId)){
		return new Counter(counterName,
			HistorySessions.find({$and: [
				{startTime: {$gt: moment().subtract(daysLength+offsetDays, 'd').toISOString()}},
				{startTime: {$lte: moment().subtract(offsetDays, 'd').toISOString()}},
			]})
		);
	}
	this.ready();
});

Meteor.methods({
	uniqueIPSource: async function(daysLength, offsetDays){
		SimLog.publish(this, {daysLength, offsetDays});
		check(daysLength, Number);
		check(offsetDays, Number);

		if(SystemRoles.isInSystemRole(Meteor.userId())){
			const uniqueIPs = await HistorySessions.rawCollection().distinct("ipFwd", {$and: [
				{startTime: {$gt: moment().subtract(daysLength+offsetDays, 'd').toISOString()}},
				{startTime: {$lte: moment().subtract(offsetDays, 'd').toISOString()}},
			]});
			return uniqueIPs.length;
		}
	}
});

Meteor.publish("admin-historySessions-guests-days-count", function (counterName, daysLength, offsetDays) {
	SimLog.publish(this, {counterName, daysLength, offsetDays});
	check(counterName, String);
	check(daysLength, Number);
	check(offsetDays, Number);

	if(SystemRoles.isInSystemRole(this.userId, ["simitless"])){
		return new Counter(counterName,
			HistorySessions.find({$and: [
				{"user.username": {$exists: false}},
				{startTime: {$gt: moment().subtract(daysLength+offsetDays, 'd').toISOString()}},
				{startTime: {$lte: moment().subtract(offsetDays, 'd').toISOString()}},
			]})
		);
	}
	this.ready();
});



// adminUserList publications
﻿Meteor.publish("admin-users-count-online", function (withGuests, search) {
	SimLog.publish(this, {search});
	check(withGuests, Boolean);
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, ["simitless-userprofiles"])) {
		const filter = { "status.online": true };
		if(search) filter["$text"] = {$search: search};
		if(!withGuests) filter.username = {$exists: true};
		return new Counter("admin-users-count-online", Meteor.users.find(filter, {fields: {_id: 1}}));
	}
	this.ready();
});

Meteor.publish("admin-users-count", function (withGuests, search) {
	SimLog.publish(this, {search});
	check(withGuests, Boolean);
	check(search, Match.Maybe(String));

	if (SystemRoles.isInSystemRole(this.userId, ["simitless-userprofiles"])) {
		const filter = {};
		if(search) filter["$text"] = {$search: search};
		if(!withGuests) filter.username = {$exists: true};
		return new Counter("admin-users-count", Meteor.users.find(filter, {fields: {_id: 1}}));
	}
	this.ready();
});

// this one has publication ID as it is used where the data is sometimes loaded from multiple publications (users can be synced through other publications basics, self, etc.)
Meteor.publish("admin-users", function (publicationId, withGuests, skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(publicationId, String);
	check(withGuests, Boolean);
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));

	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-userprofiles"])){

		//Transform function adds publicationId
		const addPubId = function(doc){
			doc[publicationId] = true;
			return doc;
		}

		const filter = {};
		if(search) filter["$text"] = {$search: search};
		if(!withGuests) filter.username ={$exists: true};

																	// prevent services from being published as this would be dangereous
		const observer = Meteor.users.find(filter, {skip, limit, fields: { services: 0 }, sort: sort || {"status.lastLogin.date": -1}}).observe({
			added: (doc) => {
				this.added('users', doc._id, addPubId(doc));
			},
			changed: (ndoc, doc) => {
				this.changed('users', doc._id, addPubId(ndoc));
			},
			removed: (doc) => {
				this.removed('users', doc._id);
			}
		});

		this.onStop(function(){
			observer.stop();
		});

	}
	this.ready();
});


Meteor.publish("currentSessionsCount", function () {
	SimLog.publish(this, {});
	if (SystemRoles.isInSystemRole(this.userId, ["simitless-userprofiles"])) {
		return new Counter("SessionsC", UserStatus.connections.find({},{fields: {_id: 1}}));
	}
	this.ready();
});

Meteor.publish("SessionsMultipleCount", function () {
	SimLog.publish(this, {});
	if (SystemRoles.isInSystemRole(this.userId, ["simitless-userprofiles"])) {
		return new Counter("SessionsMultipleC", UserStatus.connections.find({ multi: true },{fields: {_id: 1}}));
	}
	this.ready();
});

Meteor.publish("SessionsNMultipleCount", function () {
	SimLog.publish(this, {});
	return new Counter("SessionsNMultipleC", UserStatus.connections.find({ multi: false },{fields: {_id: 1}}));
});

Meteor.publish("SessionsIdleCount", function () {
	SimLog.publish(this, {});
	if (SystemRoles.isInSystemRole(this.userId, ["simitless-userprofiles"])) {
		return new Counter("SessionsIdleC", UserStatus.connections.find({ idle: true },{fields: {_id: 1}}));
	}
	this.ready();
});

Meteor.publish("aUserInfo", function () {
	SimLog.publish(this, {});
	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-userprofiles"])){
		return Meteor.users.find({}, { fields: { username: 1, emails: 1 } });
	}
	this.ready();
});


Meteor.publishComposite("admin-sessions", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));

	if(SystemRoles.isInSystemRole(this.userId, 'simitless-history')){
		return {
			find: function() {
				check(arguments, [Match.Any]);
				return UserStatus.connections.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { logOutTime: 1 } });
			},
			children: [
				{
					find: function(connection) {
						check(connection, Match.ObjectIncluding({_id: Match.DocumentId}));
						return Meteor.users.find({_id: connection.userId}, { fields: { _id: 1, profile: 1 } });
					},
				},
				{
					find: function(connection) {
						check(connection, Match.ObjectIncluding({_id: Match.DocumentId}));
						if(connection.currentApp){
							return Applications.find({_id: connection.currentApp}, {fields: {_id: 1, i18n: 1, orgId: 1}});
						}
					},
					children: [
						{
							find: function(app) {
								check(app, Match.ObjectIncluding({orgId: Match.DocumentId}));
								return Workspaces.find({_id: app.orgId}, { fields: { _id: 1, name: 1, lang :1, on: 1, icon: 1, urlid: 1, pastid: 1, referrer: 1, domains: 1, appIds: 1, billUsr: 1, residence: 1, address: 1, newBilling: 1, billing: 1, on: 1, wl: 1, markDel: 1 } });
							},
						},
					]
				},
			]
		}
	}
	this.ready();
});

Meteor.publish("admin-sessions-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if(SystemRoles.isInSystemRole(this.userId, 'simitless-history')){
		return new Counter("admin-sessions-count", UserStatus.connections.find((search && {$text: {$search: search}}) || {}));
	}
	this.ready();
});


Meteor.publish("aAppwsName", function () {
	SimLog.publish(this, {});
	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-org", "simitless-userprofiles"])){
		return [Workspaces.find({}, {fields: {name: 1}}), Applications.find({}, {fields: {i18n: 1, orgId: 1}})];
	}
	this.ready();
});


// Meteor.publish("singleUserInfo", function (userId) {
// 	SimLog.publish(this, {userId});
// 	check(userId, Match.DocumentId);
//   if (this.userId){
//     if (SystemRoles.isInSystemRole(this.userId, 'simitless-userprofiles')){
//       return Meteor.users.find({ _id: userId });
//     }else{
//       return Meteor.users.find({ _id: userId }, { fields: { profile: 1, username: 1, distrib: 1, status: 1 } });
//     }
//   }else this.ready();
// });
//
// Meteor.publish("aUserOrgs", function (user) {
// 	SimLog.publish(this, {user});
// 	check(user, String);
// 	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-org", "simitless-userprofiles"])){
// 		return Workspaces.find({ _id: { $in: SystemRoles.getGroupsForUser(user, "org-view")}}, {fields:{name: 1}});
// 	}
// 	this.ready();
// });
//
// Meteor.publish("aUserApps", function (user) {
// 	SimLog.publish(this, {user});
// 	check(user, String);
// 	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-org", "simitless-userprofiles"])){
// 		return Applications.find({ _id: { $in: SystemRoles.getGroupsForUser(user, "app-view") } }, { fields: { name: 1, on: 1 } });
// 	}
// 	this.ready();
// });


Meteor.publish("admin-invoices", function (skip, limit, search, sort) {
	SimLog.publish(this, {skip, limit, search, sort});
	check(skip, Number);
	check(limit, Number);
	check(search, Match.Maybe(String));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-revenue"]))
		return Invoices.find((search && {$text: {$search: search}}) || {}, {skip, limit, sort: sort || { date: 1 } });
	this.ready();
});

Meteor.publish("admin-invoices-count", function (search) {
	SimLog.publish(this, {search});
	check(search, Match.Maybe(String));
	if (this.userId && SystemRoles.isInSystemRole(this.userId, ["simitless-revenue"]))
		return new Counter("admin-invoices-count", Invoices.find((search && {$text: {$search: search}}) || {}));
	this.ready();
});


Meteor.publish("workspaceInvoiceName", function(custId){
  SimLog.publish(this, {custId});
  check(custId, String);
  return Workspaces.find({"stripe.id": custId}, {fields: {name: 1, icon: 1, wl: 1, "stripe.id": 1}});
});

Meteor.publishComposite("prodInvoiceName", function(custId){
  SimLog.publish(this, {custId});
  return {
    find: function(){ check(arguments, [Match.Any]); return ProductSub.find({"stripe.id": custId});},
    children: [
      { find: function(prodsub){ check(prodsub, Match.ObjectIncluding({_id: Match.DocumentId})); return Products.find({_id: prodsub.prodId}, {fields: {desc: 0, full: 0}}); } },
      { find: function(prodsub){ check(prodsub, Match.ObjectIncluding({_id: Match.DocumentId})); return Meteor.users.find({_id: prodsub.billUsr},{fields: {profile: 1}}); } },
    ]
  };
});
