import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Notifications } from '/imports/database/collections/notifications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("HeaderNotifications", function () {
	SimLog.publish(this, {});
	if (this.userId) {
		return Notifications.find({ $or: [{ to: this.userId }, { from: this.userId }], unread: true }, { sort: { on: -1 }, limit: 1 });
	} else {
		this.ready();
	}
});

Meteor.publish("HeaderNotificationsCount", function () {
	SimLog.publish(this, {});
	if(this.userId)
		return new Counter("HeaderNotificationsC", Notifications.find({to: this.userId, unread: true}));
	else this.ready();
});

Meteor.publish("NotificationPageUsersInfo", function (userids) {
	SimLog.publish(this, {userids});
	check(userids, Array);
	if (this.userId){
		SimLog.findIn(userids);
		return Meteor.users.find({ _id: { $in: userids } }, { fields: { profile: 1, username: 1 } });
	}else{
		this.ready();
	}
});

Meteor.publish("NotificationPageNotifications", function (options) {
	SimLog.publish(this, {options});
	check(options, Match.Maybe(Object));
	check(options.showRead, Match.Maybe(Boolean));
	check(options.showSent, Match.Maybe(Boolean));
	check(options.notiLimit, Number);
	check(options.filterStatus, Match.Maybe(Array));
	check(options.searchByUsername, Match.Maybe(String));

	return Notifications.find({$or: [{to: this.userId}, {from: this.userId}]});
});
