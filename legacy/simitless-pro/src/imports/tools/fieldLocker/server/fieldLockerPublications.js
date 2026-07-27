import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { EditLocks } from '/imports/database/collections/editlocks.js';
// import { Tracker } from 'meteor/tracker';

Meteor.publish("userLock", function (fieldId) {
	SimLog.publish(this, {fieldId});
	check(fieldId, String);
	// TODO find and check what is locked and if can access ? overkill or privacy issue?
	return EditLocks.find({inputId: fieldId}); //
});

Meteor.publish("userLocks", function (fieldIds) {
	SimLog.publish(this, {fieldIds});
	check(fieldIds, [String]);
	// TODO find and check what is locked and if can access ? overkill or privacy issue?
	SimLog.findIn(fieldIds);
	return EditLocks.find({inputId: {$in: fieldIds}});
});



// let logIt = true;
// Meteor.setInterval(()=>{
// 	const locks = EditLocks.find().fetch();
// 	if(locks.length > 0 || logIt){
// 		console.log("LOCKS", locks);
// 		logIt = locks.length != 0;
// 	}
// }, 5000);

//// EditLocker
// userId,
// userName,
// connectionId,
// inputId
