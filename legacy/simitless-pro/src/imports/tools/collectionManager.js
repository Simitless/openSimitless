import throwError from '/imports/tools/throwError.js';

//console.log("LOAD collectionManager.js");

// import { CollectionManager } from '/imports/tools/collectionManager.js';
export const CollectionManager = {
  validateIsCollection: function(collectionId){
    if(collectionId){
      if(collectionId.startsWith('data') && collectionId.split(/[\._]/)[1].length == 17){
        return true;
      }

      return !!~[
        'type',
        'workspace',
        'user',
        'product',
        'application',
        'dashboard',
        'graph',
        'graphseries',
        'landing',
        'workflow',
        'workflowstep'
      ].indexOf(collectionId.toLowerCase());
    }
  },
  getCollection: async function(collectionId, {history = false, doNotCreate = false} = {}){ //CollectionManager.getCollection(collectionId);
    const collectionIds = collectionId.split(/[\._]/);
		switch(collectionIds[0].toLowerCase()){
      case "data":
        const { DataManager } = await import('/imports/tools/dataManager/dataManager.js');
        return history ? DataManager.getHistoryCollection(collectionIds[1]) : DataManager.getCollection(collectionIds[1], {doNotCreate});
			case "type":
			case "types":
        const { Types, TypesHistory } = await import( '/imports/database/collections/types.js');
        return history ? TypesHistory : Types;
			case "organization":
			case "organizations":
			case "workspace":
			case "workspaces":
        const { Workspaces, WorkspacesHistory } = await import('/imports/database/collections/workspaces.js');
        return history ? WorkspacesHistory : Workspaces;
			case "user":
			case "users":
        if(history){
          const { UsersHistory } = await import('/imports/database/collections/usershistory.js');
          return UsersHistory;
        }else return Meteor.users;
			case "application":
			case "applications":
        const { Applications, ApplicationsHistory } = await import( '/imports/database/collections/applications.js');
        return history ? ApplicationsHistory : Applications;
			case "dashboard":
			case "dashboards":
        const { Dashboards, DashboardsHistory } = await import( '/imports/database/collections/dashboards.js');
        return history ? DashboardsHistory : Dashboards;
			case "product":
			case "products":
        const { Products, ProductsHistory } = await import( '/imports/database/collections/products.js');
        return history ? ProductsHistory : Products;
			case "landing":
			case "landings":
        const { Landings, LandingsHistory } = await import( '/imports/database/collections/landings.js');
        return history ? LandingsHistory : Landings;
			case "graph":
			case "graphs":
        const { Graphs, GraphsHistory } = await import( '/imports/database/collections/graphs.js');
        return history ? GraphsHistory : Graphs;
			case "graphSerie":
			case "graphSeries":
        const { GraphSeries, GraphSeriesHistory } = await import( '/imports/database/collections/graphs.js');
        return history ? GraphSeriesHistory : GraphSeries;
			case "workflow":
			case "workflows":
        const { Workflows, WorkflowsHistory } = await import('/imports/database/collections/workflows.js');
        return history ? WorkflowsHistory : Workflows;
			case "workflowstep":
			case "workflowsteps":
        const { WorkflowSteps, WorkflowStepsHistory } = await import('/imports/database/collections/workflows.js');
        return history ? WorkflowStepsHistory : WorkflowSteps;
			default: throwError(5056, {collection: collectionId, callId: 'e5056_25'});
		}
	},
  getHistoryCollection: async function(collectionId){
    return await CollectionManager.getCollection(collectionId, {history: true});
  },
  checkEditRights: async function(userId, collectionId, objectId){
    const {SystemRoles} = await import('/imports/security/systemRoles.js');
    const collectionIds = collectionId.split(/[\._]/);
    switch(collectionIds[0].toLowerCase()){
      case "data": SystemRoles.checkHasRight('edit', 'data', {_id: objectId, typeId: collectionIds[1]}, userId, 284); break;
      case "type":
      case "types": SystemRoles.checkHasRight('edit', 'type', objectId, userId, 285); break;
      case "organization":
      case "organizations":
      case "workspace":
      case "workspaces": SystemRoles.checkHasRight('edit', 'org', objectId, userId, 286); break;
      case "user":
      case "users": SystemRoles.checkLogged(); if(userId != objectId) throwError(5000);  break;
      case "application":
      case "applications": SystemRoles.checkHasRight('edit', 'app', objectId, userId, 287); break;
      case "dashboard":
      case "dashboards": SystemRoles.checkHasRight('edit', 'dash', objectId, userId, 288); break;
      case "product":
      case "products": SystemRoles.checkHasRight('edit', 'product', objectId, userId, 289); break;
      case "landing":
      case "landings": SystemRoles.checkHasRight('edit', 'landing', objectId, userId, 290); break;
      case "graph":
      case "graphs":
      case "graphSerie":
      case "graphSeries": SystemRoles.checkHasRight('edit', ['dash','landing'], objectId, userId, 291); break;
      case "workflow":
      case "workflows": SystemRoles.checkHasRight('edit', 'workflow', objectId, userId, 292); break;
      case "workflowstep":
      case "workflowsteps": SystemRoles.checkHasRight('start', 'workflow', objectId, userId, 293); break;
      default: throwError(5056, {collection: collectionId, callId: 'e5056_26'});
    }
  },
};
