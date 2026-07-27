import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { WorkspacesHistory } from '/imports/database/collections/workspaces.js';
import { WorkflowsHistory, WorkflowStepsHistory } from '/imports/database/collections/workflows.js';
import { UsersHistory } from '/imports/database/collections/usershistory.js';
import { Types, TypesHistory } from '/imports/database/collections/types.js';
import { LandingsHistory } from '/imports/database/collections/landings.js';
import { ProductsHistory } from '/imports/database/collections/products.js';
import { GraphsHistory, GraphSeriesHistory } from '/imports/database/collections/graphs.js';
import { DashboardsHistory } from '/imports/database/collections/dashboards.js';
import { ApplicationsHistory } from '/imports/database/collections/applications.js';
import { SyncedCron } from 'meteor/littledata:synced-cron';
import moment from 'moment';

// "history cleanup"
SyncedCron.add({
  name: 'History cleanup',
  schedule(parser) {
    return parser.text('at 07:10 am');
  },
  job() {
    const cutoff = moment().subtract(6, 'month').startOf('day').toISOString();

    const objectAsTypesList = SystemFields.objectFields().map(t=>t.code);
    SimLog.findIn(objectAsTypesList);

    _.flatten(
      [
        Types.find({as: {$in: objectAsTypesList}}, {fields: {_id: 1}}).map(t => DataManager.getHistoryCollection(t._id)),
        [
          TypesHistory,
          WorkspacesHistory,
          UsersHistory,
          ApplicationsHistory,
          DashboardsHistory,
          ProductsHistory,
          LandingsHistory,
          GraphsHistory,
          GraphSeriesHistory,
          WorkflowsHistory,
          WorkflowStepsHistory,
        ]
      ]
    ).forEach((collection)=>{
      const cleaned = collection.remove({ $or: [ {on: {$lte: cutoff}},{until: {$lte: cutoff}}] });
      if(cleaned > 0)
        console.log("History cleanup removed", cleaned, "items from", collection._name);
    });
  }
});
