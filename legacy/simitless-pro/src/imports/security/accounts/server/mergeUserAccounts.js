import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Workspaces, WorkspacesHistory } from '/imports/database/collections/workspaces.js';
import { Workflows, WorkflowsHistory, WorkflowSteps, WorkflowStepsHistory } from '/imports/database/collections/workflows.js';
import { Types, TypesHistory } from '/imports/database/collections/types.js';
import { Products, ProductsHistory, ProductSub } from '/imports/database/collections/products.js';
import { UsersHistory } from '/imports/database/collections/usershistory.js';
import { Landings, LandingsHistory, LandingsPublished } from '/imports/database/collections/landings.js';
import { SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { Graphs, GraphsHistory, GraphSeries, GraphSeriesHistory } from '/imports/database/collections/graphs.js';
import { Dashboards, DashboardsHistory } from '/imports/database/collections/dashboards.js';
import { Applications, ApplicationsHistory } from '/imports/database/collections/applications.js';
import { Accounts } from '/imports/security/accounts/server/enhancedAccounts.js';
import { Random } from 'meteor/random';
import ensureAccountFields from '/imports/security/accounts/server/ensureAccountFields.js';


export default function mergeUserAccounts(fromUser, toUser){  // import mergeUserAccounts from './imports/security/accounts/server/mergeUserAccounts.js';
  console.log("MERGE USER ACCOUNTS", fromUser._id, toUser._id);
  // record guestId for tracking in case we forget something
  // merge roles acquired from guest to new User, previous roles have precedence
  let userFields = null; //$push: {guestIds: fromUser._id} too much data generated in one object to record each past connection guestId

  // compute past and new rights
  let agglomeratedRights = (toUser && toUser.roles)? toUser.roles: null;
  if(agglomeratedRights && fromUser && fromUser.roles)
    agglomeratedRights = _.extend({}, fromUser.roles, agglomeratedRights);
  else if(fromUser && fromUser.roles)
    agglomeratedRights = fromUser.roles;
  if(agglomeratedRights) {
    if(!userFields) userFields = {};
    userFields.$set = {roles: agglomeratedRights};
  }

  // compute past and new roles
  let agglomeratedRoles = (toUser && toUser.roleGroup)? toUser.roleGroup: null;
  if(agglomeratedRoles && fromUser && fromUser.roleGroup)
    agglomeratedRoles = _.extend({}, fromUser.roleGroup, agglomeratedRoles);
  else if(fromUser && fromUser.roleGroup)
    agglomeratedRoles = fromUser.roleGroup;
  if(agglomeratedRoles) {
    if(!userFields) userFields = {};
    userFields.$set = {roleGroup: agglomeratedRoles};
  }

  // get init status
  if(fromUser.profile && fromUser.profile.initd){
    if(!userFields) userFields = {};
    if(!userFields.$set) userFields.$set = {};
    userFields.$set["profile.initd"] = true;
  }

  //set language default
  if(!(toUser.profile && toUser.profile.lang) || (fromUser.profile && fromUser.profile.lang != (toUser.profile && toUser.profile.lang))){
    if(!userFields) userFields = {};
    if(!userFields.$set) userFields.$set = {};
    userFields.$set["profile.lang"] = (fromUser.profile && fromUser.profile.lang) || Locale.defaultLanguage;
  }

  userFields = ensureAccountFields(toUser, userFields);

  if(userFields){ // is there anything to be migrated?
    Meteor.users.update({_id: toUser._id}, userFields);
  }

  // update billing user for new workspaces created
  Workspaces.update({billUsr: fromUser._id}, {$set: {billUsr: toUser._id}});

  // update all data on creator and last modifier
    // first the data that the user might have touched
    const objectAsTypesList = SystemFields.objectFields().map(t=>t.code);
    SimLog.findIn(objectAsTypesList);
    Applications.find({$or: [{by: fromUser._id}, {_id: {$in: SystemRoles.getGroupsForUser(fromUser)}}]}, {fields: {_id: 1}}).forEach((app)=>{
      Types.find({$or: [{appId: app._id}, {by: fromUser._id}, {_id: {$in: SystemRoles.getGroupsForUser(fromUser)}}], as: {$in: objectAsTypesList}}, {fields: {_id: 1}}).forEach((t)=>{
        DataManager.getCollection(t._id).update({by: fromUser._id}, {$set: {by: toUser._id}});
        DataManager.getCollection(t._id).update({modby: fromUser._id}, {$set: {modby: toUser._id}});
      });
    });

    // then all the other collections that have a more direct access
    [ UsersHistory, Workspaces, WorkspacesHistory, Applications, ApplicationsHistory, Types, TypesHistory, Dashboards, DashboardsHistory,
      Graphs, GraphsHistory, GraphSeries, GraphSeriesHistory, Workflows, WorkflowsHistory, WorkflowSteps, WorkflowStepsHistory,
      Landings, LandingsHistory, LandingsPublished, Products, ProductsHistory, SavedPerspectives, TransformModels].forEach(function(collection){
      collection.update({by: fromUser._id}, {$set: {by: toUser._id}});
      collection.update({modby: fromUser._id}, {$set: {modby: toUser._id}});
    });


  // migrate potential subscriptions
  ProductSub.update({userId: fromUser._id}, {$set: {userId: toUser._id}});
  ProductSub.update({billUsr: fromUser._id}, {$set: {billUsr: toUser._id}});

  // delete guest user as it won't be reused
  Meteor.users.remove({_id: fromUser._id});
};
