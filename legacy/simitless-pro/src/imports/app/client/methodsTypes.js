import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import {check, Match} from '/imports/security/extendCheck.js';


Meteor.methods({
	createType: async function (parentId, followingId, asCode, mainOptions) {
		SimLog.path({parentId, followingId,asCode, mainOptions});
		check(parentId, Match.Maybe(String));
		check(followingId, Match.Maybe(String));
		check(asCode, String);
		check(mainOptions, Object); // TODO better check to ensure content is allowable

		// check if the user can create a type in this app (if the appId comes from parentType, this is checked later)
		if (!parentId){
			const { SystemRoles } = await import('/imports/security/systemRoles.js');
			SystemRoles.checkHasRight('create', 'type', mainOptions.appId, Meteor.user(), 372);
		}else{
			const { Types } = await import('/imports/database/collections/types.js');
			var parentType = Types.findOne({ _id: parentId }); //1. find parent details, if it exists
			if (parentType) { //continue if exists
				const { SystemRoles } = await import('/imports/security/systemRoles.js');
				SystemRoles.checkHasRight('create', 'type', parentType.appId, Meteor.user(), 373); // check if the user can create a type in this app
			}
		}
		const { TypeFunctions } = await import('/imports/app/client/typesFunctions.js');
		return await TypeFunctions.createType(Meteor.userId(), Meteor.userId(), parentId, followingId, asCode, mainOptions);
	},
	changeTypeDisplayAs: async function (typeId, asCode, linkId) {
		SimLog.path({typeId, asCode, linkId});
		check(typeId, String);
		check(asCode, String);
		check(linkId, Match.Maybe(String));

		const { SystemRoles } = await import('/imports/security/systemRoles.js');
		SystemRoles.checkHasRight('edit', 'type', typeId, Meteor.user(), 374);

		const { TypeFunctions } = await import('/imports/app/client/typesFunctions.js');
		return await TypeFunctions.changeTypeDisplayAs(Meteor.userId(), Meteor.userId(), typeId, asCode, linkId);
	},
	deleteType: async function (typeId) { // should it be deleted or marked for deletion after a grace period?
		SimLog.path({typeId});
		check(typeId, String);

		const { SystemRoles } = await import('/imports/security/systemRoles.js');
		SystemRoles.checkHasRight('delete', 'type', typeId, Meteor.user(), 375);

		const { TypeFunctions } = await import('/imports/app/client/typesFunctions.js');
		return await TypeFunctions.deleteType(Meteor.userId(), Meteor.userId(), typeId);
	}
});
