// import { Workspaces } from '/imports/database/collections/workspaces.js';
// import { WorkspacesHistory } from '/imports/database/collections/workspaces.js';
import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';

export const Workspaces = new Mongo.Collection('organizations');
export const WorkspacesHistory = new Mongo.Collection('organizations_history');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [Workspaces, WorkspacesHistory].forEach(setupCollection);
}

Workspaces.findFromUrlId = function(wsUrlId){
  return Workspaces.findOne({$or: [{_id: wsUrlId},{urlid: wsUrlId},{pastid: wsUrlId}]});
}

Workspaces.get = function (wsId) {
  if(wsId){
    return Workspaces.findOne({_id: wsId});
  }
};


Workspaces.getName = function (wsId) { // unused for now, just used in noaccess template but commented out
  if (wsId) {
    const ws = Workspaces.findOne({_id: wsId}, {fields: {name: true}});
    if (ws)
      return s.prune(ws.name, 50);
  }
};

if(Meteor.isClient) {
  import { Template } from 'meteor/templating';
  import { Router } from '/imports/router/';
  import { Applications } from '/imports/database/collections/applications.js';
  import { SimLog } from '/imports/tools/simlog.js';
  import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
  import { Products, ProductsHistory, ProductSub } from '/imports/database/collections/products.js';
  import { SystemRoles } from '/imports/security/systemRoles.js';

  //console.log("LOAD db/workspaces.js");

  Workspaces.getForUser = function(user){ //getUserWorkspaces
    if(!user) user = Meteor.user();

    if(user){
      //get product workspaces
      const subsProdIds = ProductSub.find({ userId: user._id, $or: [{"stripe.subscriptions.data.0.status": "active" }, {"stripe.subscriptions.data.0.status": "trialing"}, {"stripe": {$exists: false}}] }, {fields: {prodId: 1}}).map((s) => {return s.prodId;}); // check if sub exists still or if no info to tell if it does (assume it does if no info)
      SimLog.findIn(subsProdIds);
      const prodsOrgIds = Products.find({_id: {$in: subsProdIds}}, {fields: {orgId: 1}}).map((p) => {return p.orgId;});

      //default workspaces and merge
      const wsIds = _.union(SystemRoles.getGroupsForUser(user, "org-view"), prodsOrgIds); // don't put [currentId()] in the list or users can select the Templates workspace to add to
      SimLog.findIn(wsIds);
      return Workspaces.find({_id: {$in: wsIds}}).fetch();
    }
  }

  Workspaces.getIcon = function(workspace, large){
    if(workspace && workspace.icon && (workspace.icon.url || workspace.icon.tn)){
      if(large === true || large === "large" || !workspace.icon.tn || workspace.icon.tn.length <= 0){
        return workspace.icon.url;
      }else{
        return workspace.icon.tn[0].url;
      }
    }else{
      return `//${Meteor.settings.public.servers.assets}/img/icons/workspace${workspace && workspace.on && (workspace.on.substr(21,2)%6 +1) || 1}.png`;
    }
  };

  function currentId(){
    const appUrlid = Router.getParam("appUrlId");
    if(appUrlid){
      const app = Applications.findFromUrlId(appUrlid,{fields:{_id: 1, urlid: 1, orgId: 1}});
      if(app){
        return app.orgId;
      }
    }else{
      const wsUrlId = Router.getParam("wsUrlId");
      if(wsUrlId){
        const workspace = Workspaces.findFromUrlId(wsUrlId, {fields: {_id: 1, urlid: 1}});
        if(workspace){
          return workspace._id;
        }
      }
    }
  }

  function current() {
    const wsId = currentId();
    if(wsId){
      return Workspaces.get(wsId);
    }
  }

  Workspaces.current = current;
  Workspaces.currentId = currentId;


  Workspaces.currentYear = function() {
    const workspace = current();
    if(workspace) {
      return new Date(workspace.on).getFullYear();
    }
    return new Date().getFullYear();
  }

  // import { Workspaces } from '/imports/database/collections/workspaces.js';
  Template.registerHelper('Workspaces', () => Workspaces);
}

if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Workspaces = Workspaces;
  global.DEV.WorkspacesHistory = WorkspacesHistory;
}
