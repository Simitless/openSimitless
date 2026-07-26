import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import moment from 'moment';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Notifications } from '/imports/database/collections/notifications.js';
import { Mailer } from '/imports/emails/server/mailer.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

export const InternalNotifications = {
	 notifyRole: function (roleCode, groupId, messageId, messageData, status, tooOftenCode) {  // InternalNotifications.notifyRole(roleCode, groupId, message, status, tooOftenCode);
  		check(roleCode, String);
      check(groupId, String);
      check(messageId, String);
			check(messageData, Match.Maybe(Object))
      check(status, Match.OneOf("info","normal","warning","critical","success"));
      check(tooOftenCode, Match.Maybe(String));

  		var role = SystemRoles.getRole(roleCode);
  		if (role) {
        var users = SystemRoles.findUsersInRole(roleCode, groupId).fetch();
  			var userIds = _.pluck(users, '_id');
        var userNames = _.pluck(users, 'username');

				var notifyObj = {
					from: "admin", //Meteor.userId() ? to avoid spam?
					on: (new Date()).toISOString(),
					unread: true,
					status: status
				};

        if(tooOftenCode){
          notifyObj.tooOften = tooOftenCode+"-"+groupId;
        }

				const allDestination = userNames.join(", ");

  			for (let i = 0 ; i < userIds; i++) {
					const user = Meteor.users.findOne(userIds[i], {fields: {profile: 1}});
					if(user){

						messageData.lang = user.profile.lang || Locale.currentUserLocaleOrDefault(); // add lang to support our default %{lang} in i18n strings, based on the curernt user we're sending the notification to
						notifyObj.to = user._id;
						notifyObj.message = Locale.translateForUser (user,messageId, messageData) + "<br><small><i>"+Locale.translateForUser (user, 'notify_send_messages_sent_to')+userNames.join(", ")+"</i></small>";

						var existingMessage = Notifications.findOne({to: notifyObj.to, tooOften: notifyObj.tooOften});
						if(!tooOftenCode || !moment(existingMessage.on).isSame(moment(notifyObj.on), 'day')) { //now we check if the last entry is long ago or not
							var notifId = Notifications.insert(notifyObj);

							// also, send emails
							if(tooOftenCode == "userOverQuota"){
								const workspace = Workspaces.findOne({_id: groupId}, {fields: {name: 1, urlid: 1}});
								if(workspace){
									Mailer.adminSendMail("quotasExceedUsers", {
										userId: notifyObj.to,
										"workspace_url": Meteor.absoluteUrl("w/"+workspace.urlid+"/?edit=workspace.plan"),
										"workspace_name": workspace.name || Locale.translateForUser (user,'ws_name_placeholder')
									});
								}
							}else if(tooOftenCode == "dataOverQuota"){
								const workspace = Workspaces.findOne({_id: groupId}, {fields: {name: 1, urlid: 1}});
								if(workspace){
									Mailer.adminSendMail("quotasExceedData", {
										userId: notifyObj.to,
										"workspace_url": Meteor.absoluteUrl("w/"+workspace.urlid+"/?edit=workspace.plan"),
										"workspace_name": workspace.name || Locale.translateForUser (user,'ws_name_placeholder')
									});
								}
							}else if(tooOftenCode == "filesOverQuota"){
								const workspace = Workspaces.findOne({_id: groupId}, {fields: {name: 1, urlid: 1}});
								if(workspace){
									Mailer.adminSendMail("quotasExceedFiles", {
										userId: notifyObj.to,
										"workspace_url": Meteor.absoluteUrl("w/"+workspace.urlid+"/?edit=workspace.plan"),
										"workspace_name": workspace.name || Locale.translateForUser (user,'ws_name_placeholder')
									});
								}
							}else{
								Mailer.adminSendMail("notificationEmail", {
									userId: notifyObj.to,
									"notification_text": Locale.translateForUser (user,'notify_send_system_notif') + notifyObj.message,
								});
							}
						}
					}
  			}
  			return true;
  		} else throwError(5108, {roleCode: roleCode});
  	},
		adminNotifyUser: function (userId, message, status) {
			check(userId, String);
			check(status, String);
			check(messageId, String);
			check(messageData, Match.Maybe(Object))
			const user = Meteor.users.findOne(userId, {fields: {profile: 1}});
			var notifyObj = {
				from: "admin",
				to: userId,
				on: (new Date()).toISOString(),
				message: Locale.translateForUser (user,messageId, messageData),
				unread: true,
				status: status
			};
			var notifId = Notifications.insert(notifyObj); //we insert our object into notification collection
			Mailer.adminSendMail("notificationEmail", {
				userId: notifyObj.to,
				"notification_text": Locale.translateForUser (user,'notify_send_system_notif') + notifyObj.message,
			});
		}
}
