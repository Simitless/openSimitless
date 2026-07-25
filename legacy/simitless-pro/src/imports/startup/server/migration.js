import { Meteor } from 'meteor/meteor';
import { Workspaces } from '/imports/database/collections/workspaces.js';
// import { Types } from '/imports/database/collections/types.js
// import { Applications } from '/imports/database/collections/applications.js';
// import { SystemRoles } from '/imports/security/systemRoles.js';

// DATA QUALITY / DATA MIGRATION CODE ZONE
Meteor.startup(function(){
  // console.log("MIGRATE TYPE OPTION FIELDS (no more array): ", Types.find().fetch().filter((t)=>{ return _.isArray(t.opts);}).map(t=>{ return [t._id, Types.update(t._id, {$set: {opts: {columns: t.opts}}})] }));
  // console.log("ADD DEFAULT ROLES TO APPLICATIONS", Applications.update({$or: [{roleGroups: {$exists: false}}, {roleGroups: {$eq: []}}]}, {'$set': {defRoleGroup: SystemRoles.defaultsRoleGroup, roleGroups: SystemRoles.defaultsRoleGroups }}, {multi: true}));
  // console.log("MIGRATE PRINTMODELS", TransformModels.find({content: {$exists: false}}).fetch().map((tm)=>{
  //   return TransformModels.update({_id: tm._id}, {$set: {content: tm.html, printable: true, rich: true}, $unset: {html: null}});
  // }));

  console.log("ENSURE NEWBILLING HAVE userquota set", Workspaces.update({"newBilling.userquota": 0}, {$set: {"newBilling.userquota": 1}}));
});
