import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';

//this method checks if the user's input equals any email saved in the system
Meteor.methods({
	//we call the function and pass a string as user's input
	queryEmail: function (email) {
		SimLog.path({email});
		check(email, String);	//we check if the passed parameter is a string
		var user = Meteor.user(); //we check if the user who called a method is logged in
		if (user) { //user logged in => proceeed
			return Meteor.users.findOne({ "emails.address": email }); //if we find any occurence matching email, we return true else false
		}
	}
});
