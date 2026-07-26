import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("user.publicProfile", function(userId){
	SimLog.publish(this, {userId});
	check(userId, Match.Maybe(Match.DocumentId));

	try{
		if(userId){
			return Meteor.users.find({_id: userId}, {fields: {"profile.name": 1}});
		}else {
			this.ready();
		}
	}catch(error){
		error.origin = this._name;
		error.args = arguments;
		SimLog.catch(error);
		this.ready();
	}
});
