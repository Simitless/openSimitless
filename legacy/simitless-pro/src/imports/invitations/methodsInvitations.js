import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { RolesFunctions } from '/imports/security/methodsRolesUsers.js';
import { RegexpValidate } from '/imports/tools/regexpValidate.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { Invitations } from '/imports/database/collections/invitations.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Random } from 'meteor/random';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsinvitations.js");

export const InvitationsFunctions = {
	acceptInvitation: function(callerId, userId, email, key) {
		SimLog.path({callerId, userId, email, key});
		check(email, String);
		check(key, String);
		if(Meteor.isServer){
			const invite = Invitations.findOne({email, key});
			if(invite){
				_.keys(invite.rights).forEach((group)=>{
					RolesFunctions.addRight(invite.by, userId, invite.rights[group], group);
				});
				if(!_.isEmpty(invite.roleGroup)){
					const set = {};
					_.keys(invite.roleGroup).forEach((group)=>{
						set['roleGroup.'+group] = invite.roleGroup[group];
					});
					Meteor.users.update({_id: userId}, {$set: set});
				}

				if(invite.appId){
					const checkStructure = getCheckRoleApp(invite.appId);
					if(!_.isEmpty(invite.rights)) check(invite.rights, checkStructure);
					if(!_.isEmpty(invite.roleGroup)) check(invite.roleGroup, checkStructure);

					const app = Applications.findOne({ _id: invite.appId }, { field: { orgId: 1, i18n: 1, lang: 1, urlid: 1} });

					if (app && app.orgId) {
						const ws = Workspaces.findOne({_id: app.orgId}, {fields: {billUsr: 1, name: 1}});
						if(ws){
							const user = Meteor.users.findOne({_id: userId}, {fields: {username: 1, profile: 1}});
							const billUser = Meteor.users.findOne({_id: ws.billUsr}, {fields: {profile: 1}});

							if(billUser){
								Meteor.call("addNotification", {
									from: 'admin',
									to: billUser._id,
									status: "success",
									message: Locale.translateForUser (billUser, 'notify_send_invitation_app_has_been_reclaimed', {email: email, app_name: Locale.field(app, 'name', app, user.profile.lang || Locale.defaultLanguage), username: user.username}),
								});
							}
						}
						Invitations.remove({ _id: invite._id });
						return "/a/"+app.urlid;
					}else{
						Invitations.remove({ _id: invite._id });
						return "true";
					}
				}else if(invite.orgId){
					if(!_.isEmpty(invite.rights)) check(invite.rights, {[invite.orgId]: [String]});
					if(!_.isEmpty(invite.roleGroup)) check(invite.roleGroup, {[invite.orgId]: [String]});

					const ws = Workspaces.findOne({_id: invite.orgId}, {fields: {billUsr: 1, name: 1}});
					if (ws) {
						const user = Meteor.users.findOne({_id: userId}, {fields: {username: 1, profile: 1}});

						if(ws.billUsr){
							const billUser = Meteor.users.findOne({_id: ws.billUsr}, {fields: {profile: 1}});
							if(billUser){
								Meteor.call("addNotification", {
									from: 'admin',
									to: billUser._id,
									status: "success",
									message: Locale.translateForUser (billUser, 'notify_send_invitation_ws_has_been_reclaimed', {email: email, ws_name: ws.name, username: user.username}),
								});
							}
						}
						Invitations.remove({ _id: invite._id });
						return "/w/"+ws.urlid;
					}else{
						Invitations.remove({ _id: invite._id });
						return true;
					}
				}else{
					Invitations.remove({ _id: invite._id });
					return true;
				}
			}
		}
	},
	rejectInvitation: function(callerId, email, key) {
		SimLog.path({callerId, userId, email, key});
		check(email, String);
		check(key, String);
		//TODO check user is the recipient of the invite?
		Invitations.remove({email: email, key: key});
	},
	inviteToWorkspace: function(callerId, userId, wsId, email, {rights, roleGroup} = {}){
		SimLog.path({callerId, userId, wsId, email, rights, roleGroup});
		check(wsId, String);
		check(email, String);
		check(rights, Match.Maybe({[wsId]: Match.Maybe([String])}));
		check(roleGroup, Match.Maybe({[wsId]: Match.Maybe([String])}));

		email = email.trim().toLowerCase();
		const ws = Workspaces.findOne({_id: wsId}, {fields: {name: 1, defRights: 1, defRoleGroup: 1, lang: 1}});
		if(ws){
			if(!rights || rights.length <= 0) rights = {[ws._id]: ws.defRights};
			if(!roleGroup) roleGroup = {[ws._id]: ws.defRoleGroup};

			if(RegexpValidate.email(email)){
				const invite = Invitations.findOne({email: email , orgId: wsId});
				if(invite && (rights || roleGroup)){
					const newRights = invite.rights;
					if(rights){
						const groups = _.keys(rights);
						for (let i = 0; i < groups.length; i++) {
							if(newRights[groups[i]]){
								newRights[groups[i]] = _.union(newRights[groups[i]], rights[groups[i]]);
							}
						}

						Invitations.update({_id: invite._id},{$set: {rights: _.uniqueInObjectAttributes(newRights)}});
					}
					if(roleGroup){
						const newRoles = invite.roleGroup;
						const groups = _.keys(roleGroup);
						for (let i = 0; i < groups.length; i++) {
							if(newRoles[groups[i]]){
								newRoles[groups[i]] = _.union(newRoles[groups[i]], roleGroup[groups[i]]);
							}
						}

						Invitations.update({_id: invite._id},{$set: {roleGroup: _.uniqueInObjectAttributes(newRoles)}});
					}
				}else{ // no invite found, need to create it
					const key = Random.secret();
					const newInvite = {
						email: email,
						key: key,
						orgId: ws._id,
						rights: rights && _.uniqueInObjectAttributes(rights) || null,
						roleGroup: roleGroup && _.uniqueInObjectAttributes(roleGroup) || null,
						date: (new Date()).toISOString(),
						by: userId,
					};
					const inid = Invitations.insert(newInvite);
					console.log("newWorkspaceInvite", inid, newInvite);

					if(Meteor.isServer){
						import('/imports/emails/server/mailer.js').then(({ Mailer })=>{
							const sender = Meteor.users.findOne({_id: callerId}, {fields: {profile: 1}});
							const inviteEmail = {
								orgId: ws._id,
								emailTo: email,
								"sender_name": sender && sender.profile && sender.profile.name || "an admin",
								"workspace_app_name": ws.name,
								"invitation_link": Meteor.absoluteUrl("invitations?code="+key),
								"invitation_email": email,
								lang: ws.lang
							};

							const user = Meteor.users.findOne({emails: {$elemMatch: {address: email, verified: true}}}, {fields: {profile: 1}});
							if(user){
								inviteEmail.userId = user._id;
								if(user.profile && user.profile.lang) inviteEmail.lang = user.profile.lang;
							}

							console.log("inviteEmail", inviteEmail);

							Mailer.adminSendMail("invitationToJoin", inviteEmail);
						});
					}
				}
			}else{
				console.error("INVITE ABORTED, email not valid", email);
			}
		}else{
			throwError(5061);
		}
	},
	removeWorkspaceInvite: function(callerId, userId, wsId, email, {rights, roleGroup} = {}){
		SimLog.path({callerId, userId, wsId, email, rights, roleGroup});
		check(wsId, String);
		check(email, String);
		check(rights, Match.Maybe({[wsId]: Match.Maybe([String])}));
		check(roleGroup, Match.Maybe({[wsId]: Match.Maybe([String])}));

		if(RegexpValidate.email(email)){
			const invite = Invitations.findOne({email: email , orgId: wsId});
			if(invite){
				const ws = Workspaces.findOne({_id: wsId}, {fields: {name: 1}});
				if(ws){
					if(rights || roleGroup){
						const set = {};

						if(rights){
							set.rights = invite.rights;
							const rightsGroups = _.keys(rights);
							for (let i = 0; i < rightsGroups.length; i++) {
								if(set.rights[rightsGroups[i]]){
									set.rights[rightsGroups[i]] = _.difference(set.rights[rightsGroups[i]], rights[rightsGroups[i]]);
									if(set.rights[rightsGroups[i]].length <= 0) delete set.rights[rightsGroups[i]];
								}
							}
						}

						if(roleGroup){
							set.roleGroup = invite.roleGroup;
							const rolesGroupsKeys = _.keys(roleGroup);
							for(let i = 0; i < rolesGroupsKeys.length; i++){
								if(set.roleGroup[rolesGroupsKeys[i]]){
									set.roleGroup[rolesGroupsKeys[i]] = _.difference(set.roleGroup[rolesGroupsKeys[i]], roleGroup[rolesGroupsKeys[i]]);
									if(set.roleGroup[rolesGroupsKeys[i]].length <= 0) delete set.roleGroup[rolesGroupsKeys[i]];
								}
							}
						}

						if(!_.isEmpty(set.rights || invite.rights) || !_.isEmpty(set.roleGroup || invite.roleGroup)){
							Invitations.update({_id: invite._id},{$set: set});
							return;
						}
					}

					//else
					Invitations.remove(invite._id);
					if(Meteor.isServer){
						const user = Meteor.users.findOne({emails: {$elemMatch: {address: email}}}, {fields: {profile: 1}});
						if(user){
							Meteor.call("addNotification", {
								from: 'admin',
								to: user._id,
								status: "success",
								message: Locale.translateForUser (user, 'notify_send_ws_invite_revoked', {ws_name: ws.name})
							});
						}
					}

				}
			}
		}
	},
	inviteToApplication: function(callerId, userId, appId, email, {rights, roleGroup} = {}){
		SimLog.path({callerId, userId, appId, email, rights, roleGroup});
		check(appId, String);
		check(email, String);
		check(rights, Match.Maybe(getCheckRoleApp(appId)));
		check(roleGroup, Match.Maybe(getCheckRoleApp(appId)));

		email = email.trim().toLowerCase();
		const app = Applications.findOne({_id: appId}, {fields: {defRights: 1, defRoleGroup: 1, rights: 1, roleGroup: 1, i18n: 1, lang: 1, langs: 1}});
		if(app){
			if(!rights && !roleGroup) roleGroup = {[app._id]: app.defRoleGroup};
			if(!roleGroup && (!rights || rights.length <= 0)) rights = {[app._id]: app.defRights};

			if(rights || roleGroup){
				if(RegexpValidate.email(email)){
					const invite = Invitations.findOne({email: email , appId: appId});
					if(invite){
						if(rights){
							const newRights = invite.rights;
							const groups = _.keys(rights);
							for (let i = 0; i < groups.length; i++) {
								if(newRights[groups[i]]){
									newRights[groups[i]] = _.union(newRights[groups[i]], rights[groups[i]]);
								}else{
									newRights[groups[i]] = rights[groups[i]];
								}
							}
							Invitations.update({_id: invite._id},{$set: {rights: _.uniqueInObjectAttributes(newRights)}});
						}
						if(roleGroup){
							const newRoles = invite.roleGroup;
							const groups = _.keys(roleGroup);
							for (let i = 0; i < groups.length; i++) {
								if(newRoles[groups[i]]){
									newRoles[groups[i]] = _.union(newRoles[groups[i]], roleGroup[groups[i]]);
								}else{
									newRoles[groups[i]] = roleGroup[groups[i]];
								}
							}
							Invitations.update({_id: invite._id},{$set: {roleGroup: _.uniqueInObjectAttributes(newRoles)}});
						}
					}else{
						const key = Random.secret();
						const newInvite = {
							email: email,
							key: key,
							appId: app._id,
							rights: rights && _.uniqueInObjectAttributes(rights) || null,
							roleGroup: roleGroup && _.uniqueInObjectAttributes(roleGroup) || null,
							date: (new Date()).toISOString(),
							by: userId,
						};
						const inid = Invitations.insert(newInvite);
						console.log("newAppInvite", inid, newInvite);

						if(Meteor.isServer){
							import('/imports/emails/server/mailer.js').then(({ Mailer })=>{
								const sender = Meteor.users.findOne({_id: callerId}, {fields: {"profile.name": 1}}, {fields: {profile: 1}});
								const user = Meteor.users.findOne({emails: {$elemMatch: {address: email, verified: true}}}, {fields: {profile: 1}});

								const inviteEmail = {
									appId: app._id,
									emailTo: email,
									"sender_name": sender && sender.profile && sender.profile.name || "an admin",
									"workspace_app_name": Locale.field(app, 'name', app, (user && user.profile && user.profile.lang) || Locale.defaultLanguage),
									"invitation_link": Meteor.absoluteUrl("invitations?code="+key),
									"invitation_email": email,
								}

								if(sender && sender.profile && sender.profile.lang){
									if(app.lang && app.lang == sender.profile.lang){
										inviteEmail.lang = app.lang;
									}else if(app.langs && app.langs.length > 0 && ~app.langs.indexOf(sender.profile.lang)){
										inviteEmail.lang = sender.profile.lang;
									}else if(app.lang){
										inviteEmail.lang = app.lang;
									}
								}else{ // cannot check sender
									inviteEmail.lang = app.lang;
								}

								if(user){
									inviteEmail.userId = user._id;
									if(user.profile && user.profile.lang) inviteEmail.lang = user.profile.lang;
								}

								Mailer.adminSendMail("invitationToJoin", inviteEmail);
							});
						}
					}
				}else{
					console.error("INVITE ABORTED, email not verified", email);
				}
			}else{
				console.log("no rights or roleGroup, no invitation created/modified", rights, roleGroup);
			}
		}else{
			throwError(5060);
		}
	},
	removeApplicationInvite: function(callerId, userId, appId, email, {rights, roleGroup} = {}){
		SimLog.path({callerId, userId, appId, email, rights, roleGroup});
		check(appId, String);
		check(email, String);
		check(rights, Match.Maybe(getCheckRoleApp(appId)));
		check(roleGroup, Match.Maybe(getCheckRoleApp(appId)));

		if(RegexpValidate.email(email)){
			const invite = Invitations.findOne({email: email , appId: appId});
			if (invite) {
				const app = Applications.findOne({ _id: appId });
				if(app){
					if(rights || roleGroup){
						const set = {};

						if(rights){
							set.rights = invite.rights;
							const rightsGroups = _.keys(rights);
							for (let i = 0; i < rightsGroups.length; i++) {
								if(set.rights[rightsGroups[i]]){
									set.rights[rightsGroups[i]] = _.difference(set.rights[rightsGroups[i]], rights[rightsGroups[i]]);
									if(set.rights[rightsGroups[i]].length <= 0) delete set.rights[rightsGroups[i]];
								}
							}
						}

						if(roleGroup){
							set.roleGroup = invite.roleGroup;
							const rolesGroupsKeys = _.keys(roleGroup);
							for(let i = 0; i < rolesGroupsKeys.length; i++){
								if(set.roleGroup[rolesGroupsKeys[i]]){
									set.roleGroup[rolesGroupsKeys[i]] = _.difference(set.roleGroup[rolesGroupsKeys[i]], roleGroup[rolesGroupsKeys[i]]);
									if(set.roleGroup[rolesGroupsKeys[i]].length <= 0) delete set.roleGroup[rolesGroupsKeys[i]];
								}
							}
						}

						console.log("emptyEvent?", {setright: set.rights, inviteright: invite.rights, setroles: set.roleGroup, inviteroles: invite.roleGroup});
						if(!_.isEmpty(_.keys(set.rights || invite.rights)) || !_.isEmpty(_.keys(set.roleGroup || invite.roleGroup))){
							Invitations.update({_id: invite._id},{$set: set});
							return;
						}
					}

					//else
					Invitations.remove(invite._id);
					if(Meteor.isServer){
						const user = Meteor.users.findOne({emails: {$elemMatch: {address: email}}}, {fields: {profile: 1}});
						if(user){
							Meteor.call("addNotification", {
								from: 'admin',
								to: user._id,
								status: "success",
								message: Locale.translateForUser (user, 'notify_send_app_invite_revoked', {app_name: Locale.field(app, 'name', app, user.profile.lang || Locale.defaultLanguage)})
							});
						}
		      }

				}
			}
		}
	},
}

function getCheckRoleApp(appId){
	const app = Applications.findOne(appId, {fields: {orgId: 1, _id: 1}});
	if(app){
		const typeIds = Types.find({appId}, {fields: {_id: 1}}).map((t)=>{return t._id});
		if(typeIds){
			return _.object(_.union([appId, app.orgId], typeIds).map((id)=>{ return [id, Match.Maybe([String])]}));
		}
	}
	return Object;
}


Meteor.methods({
	acceptInvitation: function(email, key) {
		SimLog.path({email, key});
		check(email, String);
		check(key, String);
		return InvitationsFunctions.acceptInvitation(Meteor.userId(), Meteor.userId(), email, key);
	},
	rejectInvitation: function(email, key) {
		SimLog.path({email, key});
		check(email, String);
		check(key, String);
		return InvitationsFunctions.rejectInvitation(Meteor.userId(), email, key);
	},
	inviteToWorkspace: function(wsId, email, {rights, roleGroup} = {}){
		SimLog.path({wsId, email, rights, roleGroup});
		check(wsId, String);
		check(email, String);
		check(rights, Match.Maybe({[wsId]: Match.Maybe([String])}));
		check(roleGroup, Match.Maybe({[wsId]: Match.Maybe([String])}));
		SystemRoles.checkHasRight('rights', 'org', wsId, Meteor.user(), 325);

		return InvitationsFunctions.inviteToWorkspace(Meteor.userId(), Meteor.userId(), wsId, email, {rights, roleGroup});
	},
	removeWorkspaceInvite: function(wsId, email, {rights, roleGroup} = {}){
		SimLog.path({wsId, email, rights, roleGroup});
		check(wsId, String);
		check(email, String);
		check(rights, Match.Maybe({[wsId]: Match.Maybe([String])}));
		check(roleGroup, Match.Maybe({[wsId]: Match.Maybe([String])}));
		SystemRoles.checkHasRight('rights', 'org', wsId, Meteor.user(), 326);

		return InvitationsFunctions.removeWorkspaceInvite(Meteor.userId(), Meteor.userId(), wsId, email, {rights, roleGroup});
	},
	inviteToApplication: function(appId, email, {rights, roleGroup} = {}){
		SimLog.path({appId, email, rights, roleGroup});
		check(appId, String);
		check(email, String);
		check(rights, Match.Maybe(getCheckRoleApp(appId)));
		check(roleGroup, Match.Maybe(getCheckRoleApp(appId)));
		SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 327);

		return InvitationsFunctions.inviteToApplication(Meteor.userId(), Meteor.userId(), appId, email, {rights, roleGroup});
	},
	removeApplicationInvite: function(appId, email, {rights, roleGroup} = {}){
		SimLog.path({appId, email, rights, roleGroup});
		check(appId, String);
		check(email, String);
		check(rights, Match.Maybe(getCheckRoleApp(appId)));
		check(roleGroup, Match.Maybe(getCheckRoleApp(appId)));
		SystemRoles.checkHasRight('rights', 'app', appId, Meteor.user(), 328);

		return InvitationsFunctions.removeApplicationInvite(Meteor.userId(), Meteor.userId(), appId, email, {rights, roleGroup});
	}
});
