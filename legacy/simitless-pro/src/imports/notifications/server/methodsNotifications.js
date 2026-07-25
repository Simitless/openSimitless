import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Notifications } from '/imports/database/collections/notifications.js';
import { Mailer } from '/imports/emails/server/mailer.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

export const NotificationsFunctions = {
	addNotification: function(callerId, userId, notifyObj) {
		SimLog.path({callerId, userId, notifyObj});
		if (userId) { //we check that the user is logged provided
			notifyObj.from = userId; //for additional security we add user's id who sent a notification
			notifyObj.createdAt = (new Date()).toISOString();
			notifyObj.unread = true;
			const notifId = Notifications.insert(notifyObj); //we insert our object into notification collection
			const sender = Meteor.users.findOne({_id: userId}, {fields: {"profile.name": 1}});
			const receiver = Meteor.users.findOne(notifyObj.to, {fields: {profile: 1}});
			if(!(receiver && receiver.status && receiver.status.online && !receiver.status.idle)){
				Mailer.adminSendMail("notificationEmail", {
					userId: notifyObj.to,
					"notification_text": ((sender && sender.profile && sender.profile.name)? sender.profile.name + ": " : "") + notifyObj.message,
				});
			}
			return true; //return true so that fields can get cleared
		} else {
			throwError(5011);
		}
	},
	//this function marks a message as read by deleting the "unread" field
	markAsRead: function(callerId, userId, notifyId) {
		SimLog.path({callerId, userId, notifyId});
		if (userId) { //again we check that the user us logged in
			var notifyObj = Notifications.findOne({ _id: notifyId }); //we check that we find the notification by the passed id
			if (notifyObj && (userId === notifyObj.to)) { //if notification exists and you are its "owner" / person who received it you can mark it as read
				Notifications.update({ _id: notifyId }, { $unset: { unread: null } }); //actual query
			}
		}
	},
	notifyCurrentUser: function (callerId, userId, message, status) {
		SimLog.path({callerId, userId, message, status});
		if (userId) { //again we check that the user us logged in
			var notifyObj = {
				from: "admin",
				to: userId,
				createdAt: (new Date()).toISOString(),
				message: message,
				unread: true,
				status: status
			};
			var notifId = Notifications.insert(notifyObj); //we insert our object into notification collection
			const sender = Meteor.users.findOne({_id: userId}, {fields: {"profile.name": 1}});
			Mailer.adminSendMail("notificationEmail", {
				userId: notifyObj.to,
				"notification_text": ((sender && sender.profile && sender.profile.name)? sender.profile.name + " said: " : "") + notifyObj.message,
			});
			return true; //return true so that fields can get cleared
		}
	},
}


//Methods for notifications
Meteor.methods({
	//this allows to add/create a new notification
	//we pass the actual object we want to insert
	addNotification: function(notifyObj) {
		SimLog.path({notifyObj});
		check(notifyObj, { from: String, to: String, status: String, message: String });
		NotificationsFunctions.addNotification(Meteor.userId(), Meteor.userId(), notifyObj);
	},
	//this function marks a message as read by deleting the "unread" field
	markAsRead: function(notifyId) {
		SimLog.path({notifyId});
		check(notifyId, Match.DocumentId);
		NotificationsFunctions.markAsRead(Meteor.userId(), Meteor.userId(), notifyId);
	},
	notifyCurrentUser: function (message, status) {
		SimLog.path({message, status});
		check(status, String);
		check(message, String);
		NotificationsFunctions.notifyCurrentUser(Meteor.userId(), Meteor.userId(), message, status);
	},
});
