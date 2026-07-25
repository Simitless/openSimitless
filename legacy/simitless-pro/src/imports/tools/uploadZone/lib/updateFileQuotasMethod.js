import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { authorizers } from '/imports/tools/uploadZone/lib/directiveGenerator.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

// update Quotas
Meteor.methods({
  updateFileQuotaUse: function (directiveName, authorizationContext, fileSize) {
    SimLog.path({directiveName, authorizationContext, fileSize});
    check(directiveName, String);
    check(authorizationContext, Match.ObjectIncluding({ wsId: Match.DocumentId }));
    check(fileSize, Match.Integer);
    if(authorizers && authorizers[directiveName] && authorizers[directiveName](authorizationContext)){
      return FileTools.updateFileQuotaUse(Meteor.userId(), Meteor.userId(), authorizationContext.wsId, fileSize);
    }else{
      throwError(5105);
    }
	},
});
