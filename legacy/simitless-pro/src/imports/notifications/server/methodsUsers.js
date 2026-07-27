import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//this is a method to check if the input from a user equals to some user found in the system
Meteor.methods({
	queryUsername: function(options) { //we call the function with username as a parameter
		SimLog.path({options});
		check(options, Object);
		check(options.value, String); //we check if the input is actually a string
		check(options.returnid, Match.Maybe(Boolean)) //we check if the method which called wants to have the _id of the user or not
		const user = Meteor.user(); //we also check if the method was called by a logged in user
		if (!user) //if the user exists we proceed
			throwError(5011);
		const searchUser = Meteor.users.findOne({ $or: [{ _id: options.value }, { username: options.value }] });
		if (searchUser)
			if (options.returnid) {
				return searchUser._id; //we run a findOne query to find a first occurience of the user's input, if something found, he can write a message to that person
			} else {
				return true;
			}
		return "";
	},
	returnUserId: function (input) {
		SimLog.path({input});
		check(input, String);
		var user = Meteor.user();
		if (user) {
			var result = Meteor.users.findOne({ $or: [{ _id: input }, { username: input }] });
			if (result && result.username && result._id)
				return result._id;
			return false;
		}
	},
});
