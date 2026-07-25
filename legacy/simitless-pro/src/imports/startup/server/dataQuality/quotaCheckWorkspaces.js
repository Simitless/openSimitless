import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Quotas } from '/imports/tools/quotas/';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { SyncedCron } from 'meteor/littledata:synced-cron';

SyncedCron.add({
	name: 'Check on quota divergence',
	schedule: function (parser) {
		return parser.text('at 03:00 am');
	},
	job: function(){
    // Workspaces.update({ _id: typeObject.orgId }, { $inc: { "billing.objUsage": iter } });
    const asList = SystemFields.objectFields().map(t=>t.code);
    SimLog.findIn(asList);
		console.log("CHECKDIV - workspaces");
    Workspaces.find({},{fields: {orgId: 1, billing: 1}}).forEach((ws)=>{
			// console.log("CHECKDIV - types for workspace", ws._id);
      Types.find({orgId: ws._id, as: {$in: asList}}, {fields: {quotaUse: 1, appId:1, orgId: 1, as: 1}}).forEach((t)=>{
				// console.log("CHECKDIV for type", t._id);
				try{
					const dataCount = DataManager.getCollection(t._id, {doNotCreate: true}).find({typeId: t._id}, {fields: {_id: 1}}).count();
					if(dataCount != t.quotaUse){
						console.warn("FIXING DIVERGENCE IN TYPE QUOTAS", t.orgId, t.appId, t._id, "old", t.quotaUse, "new", dataCount);
						Types.update(t._id, {$set: {quotaUse: dataCount}});
					}
					// else if(Meteor.isDevelopment){
					//   console.log("TYPE QUOTAS CORRECT", t.orgId, t.appId, t._id, t.quotaUse);
					// }
				}catch(error){
					if(error.error == "doNotCreateDataCollection"){
						// DATA COLLECTION DOES NOT EXIST, NOT CREATING RESTING COLLECTION
						if(Meteor.isDevelopment) console.log("Data collection does not exist (not accessed since last server reboot), skipping check", t._id);
					}else{
						throw error;
					}
				}
      });

			// console.log("CHECKDIV - workspace quota check", ws._id);
      const wquota = Quotas.wsQuotaUse(ws._id);
      if(ws.billing.objUsage != wquota){
        console.warn("FIXING DIVERGENCE IN ORG QUOTAS", ws._id, "old", ws.billing.objUsage, "new",wquota);
        Workspaces.update(ws._id, {$set: {"billing.objUsage": wquota}});
      }
      // else if(Meteor.isDevelopment){
      //   console.log("ORG QUOTAS CORRECT", ws._id, ws.billing.objUsage,wquota);
      // }
    });
  }
});
