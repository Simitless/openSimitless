import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsBillingUser.js");

// export const
export const BillingUserFunctions = {
  makeBillingUser: async function (callerId, wsId, userId) {
    SimLog.path({callerId, wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);
    const { Workspaces } = await import('/imports/database/collections/workspaces.js');
    Workspaces.update({_id: wsId, billUsr: callerId}, {$set: {newBillUsr: userId}});
  },
  cancelBillingUser: async function (callerId, wsId) {
    SimLog.path({callerId, wsId});
    check(wsId, Match.DocumentId);
    const { Workspaces } = await import('/imports/database/collections/workspaces.js');
    Workspaces.update({_id: wsId, $or: [{billUsr: callerId}, {newBillUsr: callerId}]}, {$unset: {newBillUsr: null}});
  },
  acceptBillingUser: async function (callerId, wsId) {
    SimLog.path({callerId, wsId});
    check(wsId, Match.DocumentId);
    const { Workspaces } = await import('/imports/database/collections/workspaces.js');
    Workspaces.update({_id: wsId, newBillUsr: callerId}, {$set: {billUsr: callerId}, $unset: {newBillUsr: null}});
  },
}

Meteor.methods({
  makeBillingUser: async function (wsId, userId) {
    SimLog.path({wsId, userId});
    check(wsId, Match.DocumentId);
    check(userId, Match.DocumentId);

    return await BillingUserFunctions.makeBillingUser(Meteor.userId(), wsId, userId);
  },
  cancelBillingUser: async function (wsId) {
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);

    return await BillingUserFunctions.cancelBillingUser(Meteor.userId(), wsId);
  },
  acceptBillingUser: async function (wsId) {
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);

    return await BillingUserFunctions.acceptBillingUser(Meteor.userId(), wsId);
  },
});
