import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Workflows, WorkflowSteps, WorkflowRun } from '/imports/database/collections/workflows.js';
import { Types } from '/imports/database/collections/types.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Landings } from '/imports/database/collections/landings.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { Applications } from '/imports/database/collections/applications.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD systemRoles.js");

export const SystemRoles = {  // import {SystemRoles} from '/imports/security/systemRoles.js';
  showCheckAccess: false,
  groupTypes: [
    {group:"simitless", icon: "fas fa-sun",       color: "red"},
    {group:"org",       icon: "fas fa-archive",       color: "#da4453"},
    {group:"app",       icon: "fas fa-th-large",      color: "purple"},
    {group:"type",      icon: "fas fa-database",      color: "#ec008c"},
    {group:"data",      icon: "fal fa-table",         color: "#f26522"},
    {group:"self",      icon: "fas fa-th",             color: "#007236"},
    {group:"dash",      icon: "fas fa-tachometer-alt",color: "#37bc9b"},
    {group:"workflow",  icon: "fas fa-cogs",          color: "blue"}, //ffab00
    {group:"landing",   icon: "fas fa-fire",          color: "#eebf00"},
    {group:"product",   icon: "far fa-tag",           color: "#3bafda"}
  ],
  getRoleGroupDetails: function(groupType){ //SystemRoles.getRolesOfType(groupType)
    return _.findWhere(this.groupTypes, {group: groupType});
  },
  getGroupsDetails: function(groups){
    if(groups){
      return _.map(((!_.isArray(groups))? groups.split(","): groups), (group) => {
        return SystemRoles.getRoleGroupDetails(group);
      });
    }
  },
  rights: [
    {code:"type-view",                groupType:"type",          icon:"far fa-eye",            require: []},
    {code:"type-edit",                groupType:"type",          icon:"far fa-pencil-alt",     require: ["type-view"]},
    {code:"type-delete",              groupType:"type",          icon:"fas fa-trash",          require: ["type-view", "type-edit"]},

    {code:"data-view",                groupType:"data",          icon:"far fa-eye",                                 require: []},
    {code:"data-create",              groupType:"data",          icon:"fas fa-plus",           objectOnly: true,    require: ["data-view"]},
    {code:"data-edit",                groupType:"data",          icon:"far fa-pencil-alt",                          require: ["data-view"]},
    {code:"data-delete",              groupType:"data",          icon:"fas fa-trash",          objectOnly: true,    require: ["data-view","data-edit"]},
    {code:"data-import",              groupType:"data",          icon:"fas fa-upload",         objectOnly: true,    require: ["data-view"]},
    {code:"data-export",              groupType:"data",          icon:"fas fa-download",       objectOnly: true,    require: ["data-view"]},

    {code:"self-data-view",           groupType:"self",          icon:"far fa-eye-slash",                           require: []},
    {code:"self-data-edit",           groupType:"self",          icon:"far fa-pen-square",                          require: ["self-data-view"]},
    {code:"self-data-delete",         groupType:"self",          icon:"fas fa-trash",          objectOnly: true,    require: ["self-data-view","self-data-edit"]},

    {code:"dash-view",                groupType:"dash",          icon:"far fa-eye",            require: []},
    {code:"dash-edit",                groupType:"dash",          icon:"far fa-pencil-alt",     require: ["dash-view"]},
    {code:"dash-delete",              groupType:"dash",          icon:"fas fa-trash",          require: ["dash-view","dash-edit"]},

    {code:"workflow-view",            groupType:"workflow",      icon:"far fa-eye",            require: []},
    {code:"workflow-start",           groupType:"workflow",      icon:"far fa-play-circle",    require: ["workflow-view"]},
    {code:"workflow-cancel",          groupType:"workflow",      icon:"fas fa-times",          require: ["workflow-view"]},
    {code:"workflow-edit",            groupType:"workflow",      icon:"far fa-pencil-alt",     require: ["workflow-view"]},
    {code:"workflow-delete",          groupType:"workflow",      icon:"fas fa-trash",          require: ["workflow-view","workflow-edit"]},

    {code:"app-view",                 groupType:"app",           icon:"far fa-eye",            require: []},
    {code:"app-rights",               groupType:"app",           icon:"far fa-lock",           require: ["app-view", "app-edit"]},
    {code:"app-edit",                 groupType:"app",           icon:"far fa-pencil-alt",     require: ["app-view"]},
    {code:"app-export",               groupType:"app",           icon:"far fa-file-export",    require: ["app-view", "app-edit"]},
    {code:"app-import",               groupType:"app",           icon:"far fa-file-import",    require: ["app-view", "app-edit","app-export"]},
    {code:"app-delete",               groupType:"app",           icon:"fas fa-trash",          require: ["app-view","app-edit"]},
    {code:"app-email",                groupType:"app",           icon:"fas fa-mail-bulk",      require: ["app-view"]},
    {code:"type-create",              groupType:"app",           icon:"fas fa-database",       require: ["app-view"]},
    {code:"dash-create",              groupType:"app",           icon:"fas fa-tachometer-alt", require: ["app-view"]},
    {code:"workflow-create",          groupType:"app",           icon:"fas fa-cogs",           require: ["app-view"]},

    {code:"landing-create",           groupType:"landing",       icon:"fas fa-fire",           require: ["app-view"]},
    {code:"landing-edit",             groupType:"landing",       icon:"far fa-pencil-alt",     require: ["app-view"]},
    {code:"landing-delete",           groupType:"landing",       icon:"fas fa-trash",          require: ["app-view","landing-edit"]},
    {code:"landing-publish",          groupType:"landing",       icon:"fal fa-money-bill-alt", require: ["app-view","landing-edit"]},

    {code:"product-create",           groupType:"product",       icon:"far fa-tag",            require: ["app-view"]},
    {code:"product-edit",             groupType:"product",       icon:"far fa-pencil-alt",     require: ["app-view"]},
    {code:"product-delete",           groupType:"product",       icon:"fas fa-trash",          require: ["app-view","product-edit"]},
    {code:"app-prospects",            groupType:"product",       icon:"fas fa-users",          require: ["app-view", "app-edit", "product-edit"]},

    {code:"org-view",                 groupType:"org",           icon:"far fa-eye",            require: []},
    {code:"org-edit",                 groupType:"org",           icon:"far fa-pencil-alt",     require: ["org-view"]},
    {code:"org-rights",               groupType:"org",           icon:"far fa-lock",           require: ["org-view"]},
    {code:"app-create",               groupType:"org",           icon:"fas fa-th-large",       require: ["org-view"]},
    {code:"org-billing",              groupType:"org",           icon:"fal fa-credit-card",    require: ["org-view"]},
    {code:"org-selling",              groupType:"org",           icon:"fas fa-fire",           require: ["org-view"]},
    {code:"org-delete",               groupType:"org",           icon:"fas fa-trash",          require: ["org-view","org-edit"]},

    // {code:"org-create",               groupType:"simitless",     icon:"fa-archive",       text:"create workspaces"},
    // {code:"signedup",                 groupType:"simitless",     icon:"fa-user",           text:"create workspaces"},
    {code:"org-create-ban",           groupType:"simitless",     icon:"fas fa-ban",            text:"be refused workspaces creation priviledge",                          require: []},

    {code:"simitless",                groupType:"simitless",     icon:"fas fa-cog",            text:"access the admin area of Simitless",                                 require: []},
    {code:"simitless-datamodels",     groupType:"simitless",     icon:"fas fa-database",       text:"edit the available data models of Simitless",                        require: ["simitless"]},
    {code:"simitless-prospects",      groupType:"simitless",     icon:"fas fa-ticket-alt",     text:"manage the list of invited users, view the Simitless prospects",     require: ["simitless"]},
    {code:"simitless-userprofiles",   groupType:"simitless",     icon:"fas fa-users",          text:"view all user profiles and user details (including billing)",        require: ["simitless"]},
    {code:"simitless-distrib",        groupType:"simitless",     icon:"fas fa-user-chart",     text:"handle distributor status for users",                             require: ["simitless", "simitless-userprofiles"]},
    {code:"simitless-org",            groupType:"simitless",     icon:"fas fa-archive",        text:"view workspace and application details",                             require: ["simitless"]},
    {code:"simitless-stats",          groupType:"simitless",     icon:"far fa-thermometer-three-quarters",  text:"view stats for the platform",                           require: ["simitless"]},
    {code:"simitless-rights",         groupType:"simitless",     icon:"far fa-sun",            text:"edit users access rights (including promoting and demoting admins)", require: ["simitless"]},
    {code:"simitless-impersonate",    groupType:"simitless",     icon:"fas fa-user-md",        text:"impersonate a user and change roles and rights within any workspaces and applications",  require: ["simitless"]},
    {code:"simitless-servercode",     groupType:"simitless",     icon:"fas fa-terminal",       text:"execute server side code. ss(()=>{...})",                            require: ["simitless"]},
    {code:"simitless-help",           groupType:"simitless",     icon:"fas fa-question",       text:"edit the system's help content",                                     require: ["simitless"]},
    {code:"simitless-errors",         groupType:"simitless",     icon:"fas fa-exclamation-triangle", text:"view the system errors",                                       require: ["simitless"]},
    {code:"simitless-webhooks",       groupType:"simitless",     icon:"fas fa-field-hockey",   text:"view the webhooks logs",                                       require: ["simitless"]},
    {code:"simitless-status",         groupType:"simitless",     icon:"fas fa-signal",         text:"view the system status",                                             require: ["simitless"]},
    {code:"simitless-history",        groupType:"simitless",     icon:"fal fa-history",        text:"access history session details of users and statistics",             require: ["simitless"]},
    {code:"simitless-mailing",        groupType:"simitless",     icon:"fas fa-paper-plane",    text:"access the user mailing system of Simitless",                        require: ["simitless"]},
    {code:"simitless-dbop",           groupType:"simitless",     icon:"fas fa-cloud-download", text:"download and reset db content",                                      require: ["simitless"]},
    {code:"simitless-revenue",        groupType:"simitless",     icon:"fal fa-money-bill-alt", text:"access revenue reporting and financial data generated by Simitless", require: ["simitless"]},
  ],
  getAllCodes: function(){
    return _.map(this.rights, function(d){return d.code});
  },
  getRolesOfType: function(groupType){ //SystemRoles.getRolesOfType(groupType)
    return _.where(this.rights, {groupType: groupType});
  },
  getRoleCodesOfType: function(groupType){ //SystemRoles.getRolesOfType(groupType)
    return _.map(_.where(this.rights, {groupType: groupType}), function(o){ return o.code;});
  },
  getRole: function(code){ //SystemRoles.getRole(groupType, code)
    return _.findWhere(this.rights, {code: code});
  },
  subRightsGroupFromObjectType: function (objectType){
    if(objectType == "workspace"){
      return ["org"];
    } else if(objectType == "application"){
      return ["app","type","data","self","dash","workflow","landing","product"]; //workflow
    } else if(objectType == "type"){
      return ["type","data","self"];
    } else if(objectType == "data"){
      return ["data","self"];
    } else if(objectType == "product"){
      return ["product"];
    }
    //TODO integrate Simitless admin rights screen?
  },
  lockedAdmin: ["app-view", "app-edit", "app-rights", "org-view", "org-edit", "org-rights", "simitless", "simitless-rights"], // admin cannot remove those from themselves
  defaults:{ //SystemRoles.defaults.appcreator
    appcreator:["app-view", "app-rights", "app-edit"],
    appadmin: ["app-view", "app-rights", "app-email", "type-view", "data-create", "workflow-view", "workflow-start",
                "workflow-cancel", "app-export", "app-import", "app-prospects", "app-edit", "app-delete", "type-create",
                "dash-create", "workflow-create", "landing-create", "product-create", "type-edit", "type-delete",
                "data-view", "data-edit", "data-delete", "data-import", "data-export", "dash-view", "dash-edit",
                "dash-delete", "workflow-edit", "workflow-delete", "landing-edit", "landing-delete", "landing-publish",
                "product-edit", "product-delete"],
    appuser:["app-view", "app-email", "type-view", "data-create", "dash-view", "workflow-view", "workflow-start", "workflow-cancel", "data-view", "data-edit", "data-delete", "data-import", "data-export"],
    appvisitor: ["app-view", "type-view", "dash-view", "data-view"],
    orgcreator:["org-view", "org-rights", "org-edit", "org-delete", "org-billing", "org-selling","app-create"],
    orguser: ["org-view"],
    // newuser: ["signedup"], //"org-create"
    simitless: ["simitless"], //"org-create"
    // allsimitless: ["simitless", "simitless-datamodels", "simitless-mailing", "simitless-support", "simitless-userprofiles","simitless-distrib", "simitless-org","simitless-rights", "simitless-impersonate", "simitless-servercode", "simitless-help", "simitless-status","simitless-prospects", "simitless-dbop","simitless-revenue"],
        // "org-create"
  },
  checkHasRight: function(right, objecttype, objectid, userId, callId){ //SystemRoles.checkHasRight(right, objecttype, objectid, userId, callId)
    if(SystemRoles.hasRight(right, objecttype, objectid, userId, callId)){
      return true;
    }else{
      throwError(5101, {
        actualUserId: (_.isObject(userId)? (userId.username || userId._id): userId),
        rolesNames: ((_.isArray(objecttype))? objecttype.join(" "): objecttype) + "-" + ((_.isArray(right))? right.join(" "): right),
        groupsNames: ((_.isArray(objectid))? objectid.join(" "): objectid),
        callId
      });
    }
  },
  hasDirectRight: function(user, right, context){
    return SystemRoles.userIsInRole(user, right, context)
  },
  hasRight: function (right, objecttype, objectid, userId, callId, debugBlock = false){ //SystemRoles.hasRight(right, objecttype, objectid, userId, callId)
    if(debugBlock == "debug") debugger;
    if(!objectid){
      console.error("'CAN' CHECK no objectid", JSON.stringify({callId, right, objecttype, objectid, stack: new Error().stack}), "ignoring error, continuing, returning false (no right)."); //noproduct
      return false;
    }
    SimLog.debug("SECURE", userId && userId._id || userId || "NO USER LOGGED" , "checkIfUserCan", right, objecttype, objectid);
    check(right, Match.OneOf(String, [String])); // string, string with comma separated values or array of string
    check(objecttype, Match.OneOf(String, [String])); // string, string with comma separated values or array of string
    check(objectid, Match.OneOf(String, [String], Match.ObjectIncluding({ typeId: Match.DocumentId, _id: Match.OptionalOrNull(Match.DocumentId)}), [Match.ObjectIncluding({ typeId: Match.DocumentId, _id: Match.OptionalOrNull(Match.DocumentId)})])); // string, string with comma separated values, array of string or data object
    check(userId, Match.Maybe(Match.OneOf(String,Match.ObjectIncluding({_id: Match.DocumentId })))); // user or userId (user avoids another db round trip)

    const rightSplit = (_.isArray(right))?right:right.split(',');
    const objecttypeSplit = (_.isArray(objecttype))?objecttype:objecttype.split(',');
    const objectidSplit = (_.isArray(objectid))? objectid: ( (_.isObject(objectid))? [objectid] : objectid.split(',') );

    if(userId){
      const user = (_.isObject(userId))? userId : Meteor.users.findOne({_id: userId}, { fields: { _id: 1, roles: 1, roleGroup: 1}});
      if(user){
        if(SystemRoles.isInSystemRole(user, 'simitless-impersonate')) return SimLog.auth(0, true, 'simitless');

        const prodIds =  ProductSub.find({ userId: user._id, $or: [{"stripe.subscriptions.data.0.status": "active" }, {"stripe.subscriptions.data.0.status": "trialing"}, {"stripe": {$exists: false}}]}, { fields: {prodId:1} }).map((sub) => {return sub.prodId;});
        SimLog.findIn(prodIds);
        const userProfiles = [user];
        Products.find({ _id: {$in: prodIds} }, { fields: { _id: 1, roles: 1} }).forEach((product)=>{ userProfiles.push(product)});

        for(let i=0; i<rightSplit.length; i++){
          const thisRight = rightSplit[i].trim();
          for(let j=0; j<objecttypeSplit.length; j++){
            const thisObjecttype = objecttypeSplit[j].trim();
            for(let k=0; k<objectidSplit.length; k++){
              const thisObjectid = _.isString(objectidSplit[k]) ? objectidSplit[k].trim(): objectidSplit[k];
              SimLog.debug("SECURE", user && user._id, "checkIfUserCan - ITEM", thisRight, thisObjecttype, thisObjectid);

              if(!!~['view','edit','create','delete','email','export','import','start','cancel','publish','rights','billing','selling','prospects'].indexOf(thisRight)
                  && !!~['org','workspace','app','type','data','self-data','all-data','dash','workflow','file', 'landing','product'].indexOf(thisObjecttype)
                  && thisObjectid){
                        // 'all-data' remove 'all-' in actual test and prvent 'self-' testing
                        // 'self-data, test only for self
                        // 'data' tests for 'self-' and 'all-''

                if('data' == thisObjecttype || 'self-data' == thisObjecttype || 'all-data' == thisObjecttype){
                  const userright = (('self-data' == thisObjecttype)? 'self-data-' : 'data-') + thisRight;
                  if('create' == thisRight){ // most likelly an app or type object to check if data can be created
                    if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)){
                      return SimLog.auth(1, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);
                    }else{ // but may be a type object that has no override flag (app settings apply)
                      const type = Types.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {override: 1, roleGroups: 1, defRoleGroup: 1, appId: 1}});
                      if(type){ //it was!
                        if(type.override){
                          if(SystemRoles.userOneProfileInRole(userProfiles, userright, type))
                            return SimLog.auth(2, true, type.appId/*, {userProfiles, userright, thisObjectid}*/);
                        }else{
                          if(SystemRoles.userOneProfileInRole(userProfiles, userright, type.appId))
                            return SimLog.auth(77, true, type.appId/*, {userProfiles, userright, thisObjectid}*/);
                        }
                      }
                    }
                  }else if(!!~['view','edit','delete','import','export'].indexOf(thisRight)){ // not a create right
                    const data = _.isObject(thisObjectid) && thisObjectid._id && thisObjectid.typeId && DataManager.getCollection(thisObjectid.typeId).findOne({_id: thisObjectid._id}, {fields: {override: 1, roleGroups: 1, defRights: 1, _id: 1, by: 1, typeId: 1}});
                    if(data){ // this is a data object
                      if(data.override){ // does it have its own rights (override)?
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, data._id)) /* can it be _accessed_ generally?*/ return SimLog.auth(3, true, data._id/*, {userProfiles, userright, thisObjectid}*/);
                        else /*-or maybe just _accessed_ by self?*/ if(data.by == user._id && ('all-data' != thisObjecttype) && SystemRoles.userOneProfileInRole(userProfiles, 'self-'+userright, data._id)) return SimLog.auth(4, true, data._id/*, {userProfiles, userright, thisObjectid}*/);
                      }else{
                        const type = Types.findOne({_id: data.typeId}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1}});
                        if(type){
                          if(!data.override && type.override){
                            if(SystemRoles.userOneProfileInRole(userProfiles, userright, type)) return SimLog.auth(5, true/*, {userProfiles, userright, thisObjectid}*/);
                            else if(data.by == user._id && ('all-data' != thisObjecttype) && SystemRoles.userOneProfileInRole(userProfiles, 'self-'+userright, type)) return SimLog.auth(6, true, type._id/*, {userProfiles, userright, thisObjectid}*/);
                          }else if(!data.override && !type.override && type.appId){
                            if(SystemRoles.userOneProfileInRole(userProfiles, userright, type.appId)) return SimLog.auth(7, true);
                            else if(data.by == user._id && ('all-data' != thisObjecttype) && SystemRoles.userOneProfileInRole(userProfiles, 'self-'+userright, type.appId)) return SimLog.auth(8, true, type.appId/*, {userProfiles, userright, thisObjectid}*/);
                          }
                        }else{ // Data found but Type not found... something's not right probably but we'll check for rights anyway, just in case...
                          console.warn("Rights check incoherence", user, userright, thisObjectid);
                          Meteor.call("logError", error, {userRoleError: "Data found but Type not found... something's not right",  userId: user._id, userright: userright, objectid: thisObjectid, logHistory: Meteor.isClient && JSON.stringify(console.logHistory) || undefined});
                          if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(9, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);
                        }
                      }
                    }else{ // direct type id check, not the data
                      const type = Types.findOne({_id: _.isObject(thisObjectid) && (thisObjectid._id || thisObjectid.typeId) || thisObjectid}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1}});
                      const rightsToTest = ('data' == thisObjecttype)? [userright, 'self-'+userright] : [userright];
                      if(type){
                        if(type.override){ // || 'type' == thisObjecttype
                          if(SystemRoles.userOneProfileInRole(userProfiles, rightsToTest , type)) return SimLog.auth(10, true, type/*, {userProfiles, userright, thisObjectid}*/);
                        }else if(type.appId){
                          if(SystemRoles.userOneProfileInRole(userProfiles, rightsToTest , type.appId)) return SimLog.auth(11, true, type.appId/*, {userProfiles, userright, thisObjectid}*/);
                        }
                      } else { // Type not found, this was the appId all along
                        if(SystemRoles.userOneProfileInRole(userProfiles, rightsToTest , thisObjectid)) return SimLog.auth(12, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);
                      }
                    }
                  }
                }else if('type' == thisObjecttype){
                  const userright = thisObjecttype+'-'+thisRight;
                  if('create' == thisRight){
                    if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(13, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/); // that should be the appId
                  }else if(!!~['view','edit','delete'].indexOf(right)){
                    const type = Types.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1}});
                    if(type){
                      if(type.override && 'edit' != thisRight && 'delete' != thisRight){ // don't lock the app editor out of the type edition when just overridden
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, type)) return SimLog.auth(14, true, type/*, {userProfiles, userright, thisObjectid}*/);
                      }else if(type.appId){
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, type.appId)) return SimLog.auth(15, true, type.appId/*, {userProfiles, userright, thisObjectid}*/);
                      }
                    }else{ // Type not found, this was the appId all along
                      if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(16, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);
                    }
                  }
                }else if('app' == thisObjecttype){
                  const userright = thisObjecttype+'-'+thisRight;
                  if('create' == thisRight){
                    if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(17, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/); // that sholud be the orgId
                  }else if(!!~['view','edit','delete','email','export','import','rights','prospects'].indexOf(thisRight)){
                    const app = Applications.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1}});
                    if(app){
                      if(SystemRoles.userOneProfileInRole(userProfiles, userright, app._id)) return SimLog.auth(18, true, app._id/*, {userProfiles, userright, thisObjectid}*/);
                    }else{
                      const type = Types.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1}});
                      if(type){
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, type.appId)) return SimLog.auth(58, true, type.appId/*, {userProfiles, userright, thisObjectid}*/);
                      }else{
                        const data = _.isObject(thisObjectid) && thisObjectid._id && thisObjectid.typeId && DataManager.getCollection(thisObjectid.typeId).findOne({_id: thisObjectid._id}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1}});
                        if(data){
                          if(SystemRoles.userOneProfileInRole(userProfiles, userright, data.appId)) return SimLog.auth(59, true, data.appId/*, {userProfiles, userright, thisObjectid}*/);
                        }
                      }
                    }
                  }
                }else if('org' == thisObjecttype || 'workspace' == thisObjecttype){
                  const userright = thisObjecttype+'-'+thisRight;
                  if('create' == thisRight){
                    if(SystemRoles.userOneProfileInRole(userProfiles, userright, 'simitless')) return SimLog.auth(19, true, 'simitless'/*, {userProfiles, userright, thisObjectid}*/);
                  }else if(!!~['view','edit','delete','rights', 'billing','selling'].indexOf(thisRight)){
                    const workspace =  Workspaces.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1}});
                    if(workspace){
                      if(SystemRoles.userOneProfileInRole(userProfiles, userright, workspace._id)) return SimLog.auth(20, true, workspace._id/*, {userProfiles, userright, thisObjectid}*/);
                    }
                  }
                }else if('dash' == thisObjecttype){
                  const userright = thisObjecttype+'-'+thisRight;
                  if('create' == thisRight){
                    if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(21, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/); // that should be the appId
                  }else if(!!~['view','edit','delete'].indexOf(thisRight)){
                    const dash = Dashboards.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1}});
                    if(dash){
                      if(dash.override){
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, dash)) return SimLog.auth(22, true, dash._id/*, {userProfiles, userright, thisObjectid}*/);
                      }else if(dash.appId){
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, dash.appId)) return SimLog.auth(23, true, dash.appId/*, {userProfiles, userright, thisObjectid}*/);
                      }
                    }else{ // Dash not found, this was probably the appId all along
                      if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(24, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);
                    }
                  }
                }else if('workflow' == thisObjecttype){
                  const userright = thisObjecttype+'-'+thisRight;
                  if('create' == thisRight){
                    if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(29, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/); // that should be the appId
                  }else if(!!~['view','edit','delete','start','cancel'].indexOf(thisRight)){
                    const workflow = Workflows.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1}});
                    if(workflow){
                      if(workflow.override){
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, workflow)) return SimLog.auth(30, true, workflow._id/*, {userProfiles, userright, thisObjectid}*/);
                      }else if(workflow.appId){
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, workflow.appId)) return SimLog.auth(31, true, workflow.appId/*, {userProfiles, userright, thisObjectid}*/);
                      }
                    }else{
                      const workflowRun = WorkflowRun.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1, wfId: 1}});
                      if(workflowRun){
                        if(workflowRun.override){
                          if(SystemRoles.userOneProfileInRole(userProfiles, userright, workflowRun)) return SimLog.auth(32, true, workflowRun._id/*, {userProfiles, userright, thisObjectid}*/);
                        }else if(workflowRun.wfId){
                          const workflow = Workflows.findOne({_id: workflowRun.wfId});
                          if(workflow){
                            if(workflow.override){
                              if(SystemRoles.userOneProfileInRole(userProfiles, userright, workflow)) return SimLog.auth(33, true, workflow._id/*, {userProfiles, userright, thisObjectid}*/);
                            }else if(workflow.appId){
                              if(SystemRoles.userOneProfileInRole(userProfiles, userright, workflow.appId)) return SimLog.auth(34, true, workflow.appId/*, {userProfiles, userright, thisObjectid}*/);
                            }
                          }
                        }
                      }else{ // Workflow not found, this was probably the appId all along
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(35, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);
                      }
                    }
                  }
                }else if('landing' == thisObjecttype){
                  const userright = thisObjecttype+'-'+thisRight;
                  if('create' == thisRight){
                    if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(36, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);  // that should be the appId
                  }else if(!!~['publish','edit','delete'].indexOf(thisRight)){
                    const landing = Landings.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, appId: 1}});
                    if(landing && landing.appId){
                      if(SystemRoles.userOneProfileInRole(userProfiles, userright, landing.appId)) return SimLog.auth(37, true, landing.appId/*, {userProfiles, userright, thisObjectid}*/);
                    }else{ // Landing not found, this was probably the appId all along
                      if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(38, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);
                    }
                  }
                }else if('product' == thisObjecttype){
                  const userright = thisObjecttype+'-'+thisRight;
                  if('create' == thisRight){
                    if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(39, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/); // that should be the appId
                  }else if(!!~['edit','delete'].indexOf(thisRight)){
                    const product = Products.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, appId: 1, override: 1, roleGroups: 1, defRights: 1}});
                    if(product){
                      if(product.override){
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, product)) return SimLog.auth(40, true, product._id/*, {userProfiles, userright, thisObjectid}*/);
                      }else if(product.appId){
                        if(SystemRoles.userOneProfileInRole(userProfiles, userright, product.appId)) return SimLog.auth(41, true, product.appId/*, {userProfiles, userright, thisObjectid}*/);
                      }
                    }else{ // product not found, this was probably the appId all along
                      if(SystemRoles.userOneProfileInRole(userProfiles, userright, thisObjectid)) return SimLog.auth(42, true, thisObjectid/*, {userProfiles, userright, thisObjectid}*/);
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    if(SystemRoles.showCheckAccess) console.log("NO PERSONAL ACCESS, CHECK OPEN", right, objecttype, objectid, userId);

    // no user is logged or no rights given, check for open app
    for(let i=0; i<rightSplit.length; i++){
      const thisRight = rightSplit[i].trim();
      for(let j=0; j<objecttypeSplit.length; j++){
        const thisObjecttype = objecttypeSplit[j].trim();
        for(let k=0; k<objectidSplit.length; k++){
          const thisObjectid = _.isString(objectidSplit[k]) ? objectidSplit[k].trim(): objectidSplit[k];

          if(
            (thisObjectid && 'view' == thisRight && !!~['app','type','data','self-data','all-data','dash','workflow','file'].indexOf(thisObjecttype))
            || (thisObjectid && !!~['create','view','edit','delete','import','export'].indexOf(thisRight) && ('data' == thisObjecttype || 'self-data' == thisObjecttype || 'all-data' == thisObjecttype))
            || ( thisObjectid && 'start' == thisRight && 'workflow' == thisObjecttype)
          ){

            if('data' == thisObjecttype || 'self-data' == thisObjecttype || 'all-data' == thisObjecttype){
              const userright = (('self-data' == thisObjecttype)? 'self-data-' : 'data-') + thisRight;
              const data = _.isObject(thisObjectid) && thisObjectid._id && thisObjectid.typeId && DataManager.getCollection(thisObjectid.typeId).findOne({_id: thisObjectid._id}, {fields: {override: 1, roleGroups: 1, _id: 1, defRights: 1, typeId: 1}});
              if(data){
                if(data.typeId){ // this is a data object // does it have its own rights (override)?
                  const type = Types.findOne({_id: data.typeId}, {fields: {_id: 1, defRights: 1, appId: 1, override: 1, roleGroups: 1}});
                  if(type){
                    if(type.appId){
                      const app = Applications.findOne({_id: type.appId}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
                      if(app){
                        if(app.model){
                          if(data.override){
                            return SimLog.auth(59, data.defRights && !!~data.defRights.indexOf(userright), data._id);
                          }else if(type.override){ // type.override
                            return SimLog.auth(58, type.defRights && !!~type.defRights.indexOf(userright), type._id);
                          }else{
                            return SimLog.auth(43, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                          }
                        }else return SimLog.auth(60, false, app._id); // we are at the right place (objects found), but the app is not open
                      }
                    }
                  }
                }
              }else{ // Data not found, this is maybe the typeId
                const type = Types.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, appId: 1, override: 1, roleGroups: 1}});
                if(type){
                  if(type.appId){
                    const app = Applications.findOne({_id: type.appId}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
                    if(app){
                      if(app.model){
                        if(type.override){
                          return SimLog.auth(61, type.defRights && !!~type.defRights.indexOf(userright), type._id);
                        }else{
                          return SimLog.auth(44, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                        }
                      }else return SimLog.auth(62, false, app._id); // we are at the right place (objects found), but the app is not open
                    }
                  }
                }else{ // Type not found, this was probably the appId all along
                  const app = Applications.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
                  if(app){
                    if(app.model){
                      return SimLog.auth(45, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                    }else return SimLog.auth(63, false, app._id); // we are at the right place (objects found), but the app is not open
                  }
                }
              }
            }else if('type' == thisObjecttype){
              const userright = thisObjecttype+'-'+thisRight;
              const type = Types.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, appId: 1, override: 1, roleGroups: 1}});
              if(type){
                if(type.appId){
                  const app = Applications.findOne({_id: type.appId}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
                  if(app){
                    if(app.model){
                      if(type && type.override){
                        return SimLog.auth(64, type.defRights && !!~type.defRights.indexOf(userright), type._id);
                      }else{
                        return SimLog.auth(46, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                      }
                    }else return SimLog.auth(65, false, app._id); // we are at the right place (objects found), but the app is not open
                  }
                }
              }else{ // Type not found, this was probably the appId all along
                const app = Applications.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
                if(app){
                  if(app.model){
                    return SimLog.auth(47, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                  }else return SimLog.auth(66, false, app._id); // we are at the right place (objects found), but the app is not open
                }
              }
            }else if('app' == thisObjecttype){
              const userright = thisObjecttype+'-'+thisRight;
              const app = Applications.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
              if(app){
                if(app.model){
                  return SimLog.auth(48, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                }else return SimLog.auth(67, false, app._id); // we are at the right place (objects found), but the app is not open
              }
            }else if('dash' == thisObjecttype){
              const userright = thisObjecttype+'-'+thisRight;
              const dash = Dashboards.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, appId: 1, override: 1, roleGroups: 1}});
              if(dash){
                if(dash.appId){
                  const app = Applications.findOne({_id: dash.appId}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
                  if(app){
                    if(app.model){
                      if(dash.override){
                        return SimLog.auth(71, dash.defRights && !!~dash.defRights.indexOf(userright), dash._id);
                      }else{
                        return SimLog.auth(49, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                      }
                    }else return SimLog.auth(72, false, app._id); // we are at the right place (objects found), but the app is not open
                  }
                }
              }else{ // Dash not found, this was probably the appId all along
                const app = Applications.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
                if(app){
                  if(app.model){
                    return SimLog.auth(50, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                  }else return SimLog.auth(68, false, app._id); // we are at the right place (objects found), but the app is not open
                }
              }
            }else if('workflow' == thisObjecttype){
              const userright = thisObjecttype+'-'+thisRight;
              const workflow = Workflows.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, appId: 1}});
              if(workflow){
                if((workflow.open && !workflow.passProtect)){
                  return true;
                }else if (workflow.appId){
                  const app = Applications.findOne({_id: workflow.appId});
                  if(app){
                    if(app.model){
                      if(workflow.override){
                        return SimLog.auth(73, workflow.defRights && !!~workflow.defRights.indexOf(userright), workflow._id);
                      }else{
                        return SimLog.auth(53, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                      }
                    }else return SimLog.auth(74, false, app._id); // we are at the right place (objects found), but the app is not open
                  }
                }
              }else{
                const workflowRun = WorkflowRun.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1,  wfId: 1}});
                if(workflowRun){
                  if(workflowRun.wfId){
                    const workflow = Workflows.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, appId: 1, open: 1, passProtect: 1}});
                    if(workflow){
                      if((workflow.open && !workflow.passProtect)){
                        return SimLog.auth(54, true, thisObjectid/*, {userStatus: userright, thisObjectid}*/);
                      }else if (workflow.appId){
                        const app = Applications.findOne({_id: workflow.appId});
                        if(app){
                          if(app.model){
                            if(workflow.override){
                              return SimLog.auth(75, workflow.defRights && !!~workflow.defRights.indexOf(userright), workflow._id);
                            }else{
                              return SimLog.auth(55, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                            }
                          }else return SimLog.auth(76, false, app._id); // we are at the right place (objects found), but the app is not open
                        }
                      }
                    }
                  }
                }else{ // Workflow not found, this was probably the appId all along
                  const app = Applications.findOne({_id: _.isObject(thisObjectid) && thisObjectid._id || thisObjectid}, {fields: {_id: 1, defRights: 1, open: 1, passProtect: 1, model: 1}});
                  if(app){
                    if(app.model){
                      return SimLog.auth(56, app.defRights && !!~app.defRights.indexOf(userright), app._id/*, {userStatus: userright, thisObjectid}*/);
                    }else return SimLog.auth(70, false, app._id); // we are at the right place (objects found), but the app is not open
                  }
                }
              }
            }
          }
        }
      }
    }
    // we haven't found one good reason to grant access
    if(SystemRoles.showCheckAccess) console.log("NO ACCESS", right, objecttype, objectid, userId && userId._id || userId);
    return SimLog.auth(57, false);
  },
  userOneProfileInRole: function(userProfiles, userright, thisObjectid){
    const objectId = _.isObject(thisObjectid) && thisObjectid._id || thisObjectid;
    // const object = _.isObject(thisObjectid) && thisObjectid || null;
    const appId = _.isObject(thisObjectid) && thisObjectid.appId || null;

    for(let i = 0; i < userProfiles.length; i++){
      if(SystemRoles.userTestOneProfile(userProfiles[i], userright, objectId, appId)) return true
    }

  },
  userTestOneProfile: function(userProfile, userright, objectId, appId){
    if(SystemRoles.userIsInRole(userProfile, userright, objectId)) return true;

    // console.log("userOneProfileInRole", userProfiles, userright, thisObjectid);
    // if normal rights not found, expend search to roleGroups

    if(
      userProfile && userProfile.roleGroup &&
      (
        (userProfile.roleGroup[objectId] && SystemRoles.userIsInRole({roles: SystemRoles.resolveRoleGroupRights(objectId, userProfile.roleGroup[objectId])}, userright, objectId))
      ||
        (appId && userProfile.roleGroup[appId] && SystemRoles.userIsInRole({roles: SystemRoles.resolveRoleGroupRights(objectId, userProfile.roleGroup[appId])}, userright, objectId))
      )

    ) return true;
  },


  isSubscribedToProduct: function(userId, appIds){
    const prodIds =  ProductSub.find({ userId, $or: [{"stripe.subscriptions.data.0.status": "active" }, {"stripe.subscriptions.data.0.status": "trialing"}, {"stripe": {$exists: false}}]}, { fields: {prodId:1} }).map((sub) => {return sub.prodId;});
    if(_.isArray(prodIds) && prodIds.length > 0){
      SimLog.findIn(prodIds);
      const appIdsArray = (_.isArray(appIds) && appIds || [appIds]);
      SimLog.findIn(appIdsArray);
      return !! Products.findOne({ _id: {$in: prodIds}, appId: {$in: appIdsArray} }, { fields: { _id: 1, roles: 1} });
    }else{
      return false;
    }
  },

  checkIsInSystemRole: function(user, systemRole = ["simitless"]){ //SystemRoles.checkIsInSystemRole(user, systemRole)
    if(SystemRoles.isInSystemRole(user, systemRole)){
      return true;
    }else{
      throwError(5101, {
        actualUserId: (_.isObject(userId)? (user.username || userId._id): userId),
        rolesNames: ((_.isArray(right))? right.join(" "): right) + ((_.isArray(objecttype))? objecttype.join(" "): objecttype),
        groupsNames: ((_.isArray(objectid))? objectid.join(" "): objectid),
        callId: 407
      });
    }
  },
  isInSystemRole: function(user, systemRole = ["simitless"]){ //SystemRoles.isInSystemRole(user, 'simitless-datamodels')
    return SystemRoles.userIsInRole(user, systemRole, "simitless"); // user or userId, as per Roles library
  },
  isBanned: function(user){ //SystemRoles.isBanned
    return SystemRoles.userIsInRole(user, 'org-create-ban', 'simitless'); // user or userId, as per Roles library
  },

  checkLogged: function(){ // SystemRoles.checkLogged()
    if(!Meteor.userId()) throwError(5011);
  },

  getGroupsForUser: function(user, role){
    if (role) {
      const userGroups = [];
      _.each(user.roles, function(groupRoles, groupId) {
        if (_.contains(groupRoles, role)) {
          userGroups.push(groupId);
        }
      });

      _.each(user.roleGroup, function(groupRoles, groupId) {
        //search for roleGroups in Workspaces or Applications
        const object = role.startsWith('org-') && Workspaces.findOne(groupId) || role.startsWith('app-') && Applications.findOne(groupId)
        if(object && object._id){
          for(let i = 0; i < groupRoles.length; i++){
            const objRole = _.findWhere(object.roleGroups, {id: groupRoles[i]});
            if(objRole && objRole.rights &&  objRole.rights.length > 0){
              if(_.contains(objRole.rights, role)){
                userGroups.push(groupId);
                break; // adding the group once is sufficient
              }
            }
          }
        }
      });

      return userGroups;
    }else{
      return _.union(_.keys(user.roles), _.keys(user.roleGroup));
    }
  },
  findUsersInRole: function(role, groupId, mongoUsersOptions = {fields: {profile: 1, username: 1, roles: 1, roleGroup: 1}}){
     // ensure array to simplify query logic
     if(role && role.length > 0){
       const roles = (_.isArray(role) && role) || [role];

       if (groupId) {
         if ('string' !== typeof groupId) throw new Error ("SystemRoles error: Invalid parameter 'groupId'. Expected 'string' type");
         if ('$' === groupId[0]) throw new Error ("SystemRoles error: groups can not start with '$'");
         groupId = groupId.replace(/\./g, '_') // convert any periods to underscores
       }

       const selector = [
         {['roles.'+groupId]: {$in: roles}},
       ];

       //search for applicable roleGroups in Applications and Workspaces
       for (let i = 0; i < roles.length; i++) {
         const object = roles[i].startsWith('org-') && Workspaces.findOne(groupId) || roles[i].startsWith('app-') && Applications.findOne(groupId);
         if(object && object._id && object.roleGroups){
           for (let j = 0; j < object.roleGroups.length; j++) {
             const rg = object.roleGroups[j];
             if(_.contains(rg.rights, roles[i])){
               selector.push({['roleGroup.'+groupId]: rg.id},)
             }
           }
         }
       }

       // console.log("findUsersInRole", selector);
       return Meteor.users.find({$or: selector}, mongoUsersOptions);
     }
  },
  resolveRoleGroupRights: function(groupId, rolesGroups){ // SystemRoles.resolveRoleGroupRights(groupId, roles)
    const roles = {};
    const rolesGroupsArray = ((_.isArray(rolesGroups))) ? rolesGroups : ((_.isString(rolesGroups))? [rolesGroups] : []);
    if(rolesGroupsArray.length > 0){
      let filters = {_id: groupId};
      const app = Applications.findOne(filters);

      const addRights = function(obj){
        for (var i = 0; i < rolesGroupsArray.length; i++) {
          const rg = _.findWhere(obj.roleGroups, {id: rolesGroupsArray[i]});
          if(rg){
            roles[obj._id] = _.union(rg.rights, roles[obj._id] || [])
          }
        }
      }

      if(app && app._id){
        addRights(app);
        filters = {appId: app._id, override: true};
      }

      // search for other types, either direct objecId in case no app was found or sub-object of app in case it was found
      Types.find(filters, {fields: {roleGroups: 1}}).forEach(addRights);
      Dashboards.find(filters, {fields: {roleGroups: 1}}).forEach(addRights);
      Workflows.find(filters, {fields: {roleGroups: 1}}).forEach(addRights);
      WorkflowRun.find(filters, {fields: {roleGroups: 1}}).forEach(addRights);
      Landings.find(filters, {fields: {roleGroups: 1}}).forEach(addRights);
      Products.find(filters, {fields: {roleGroups: 1}}).forEach(addRights);
    }

    // console.log("resolveRoleGroupRights", groupId, rolesGroups, roles);
    return roles;
  },

  addRights: function(users, roles, group){
    // use Template pattern to update user roles
    if (!users) throw new Error ("Missing 'users' param")
    if (!roles) throw new Error ("Missing 'roles' param")
    if (!group) throw new Error ("Missing 'group' param")
    else {
      if ('string' !== typeof group)
        throw new Error ("Roles error: Invalid parameter 'group'. Expected 'string' type")
      if ('$' === group[0])
        throw new Error ("Roles error: groups can not start with '$'")

      // convert any periods to underscores
      group = group.replace(/\./g, '_')
    }

    // ensure arrays to simplify code
    if (!_.isArray(users)) users = [users]
    if (!_.isArray(roles)) roles = [roles]

    // remove invalid roles
    roles = _.reduce(roles, function (memo, role) {
      if (role
          && 'string' === typeof role
          && role.trim().length > 0) {
        memo.push(role.trim())
      }
      return memo
    }, [])

    // ensure users is an array of user ids
    users = _.reduce(users, function (memo, user) {
      if ('string' === typeof user) {
        memo.push(user);
      } else if ('object' === typeof user) {
        if ('string' === typeof user._id) {
          memo.push(user._id)
        }
      }
      return memo
    }, [])

    // update all users
    try {
      const update = {$addToSet: {['roles.' + group]: {$each: roles}}};
      if(Meteor.isClient){
        // On client, iterate over each user to fulfill Meteor's
        // 'one update per ID' policy
        _.each(users, function (user){
          Meteor.users.update({_id: user}, update)
        });
      }else{
        // On the server we can use MongoDB's $in operator for
        // better performance
        Meteor.users.update(
          {_id: {$in: users}},
          update,
          {multi: true}
        );
      }
    }catch (ex) {
      if (ex.name === 'MongoError' && isMongoMixError(ex.errmsg || ex.err)) {
        throw new Error ("Roles error: Can't mix grouped and non-grouped roles for same user")
      }

      throw ex;
    }
  },

  removeRights: function(users, roles, group){
    if (!users) throw new Error ("Missing 'users' param")
    if (!roles) throw new Error ("Missing 'roles' param")
    if (!group) throw new Error ("Missing 'group' param")
    else {
      if ('string' !== typeof group)
        throw new Error ("Roles error: Invalid parameter 'group'. Expected 'string' type")
      if ('$' === group[0])
        throw new Error ("Roles error: groups can not start with '$'")

      // convert any periods to underscores
      group = group.replace(/\./g, '_')
    }

    // ensure arrays
    if (!_.isArray(users)) users = [users]
    if (!_.isArray(roles)) roles = [roles]

    // ensure users is an array of user ids
    users = _.reduce(users, function (memo, user) {
      if ('string' === typeof user) {
        memo.push(user)
      } else if ('object' === typeof user) {
        if ('string' === typeof user._id) {
          memo.push(user._id)
        }
      }
      return memo
    }, [])

    // update all users, remove from roles set
    try {
      const update = {$pullAll: {['roles.'+group]: roles}}
      if (Meteor.isClient) {
        // Iterate over each user to fulfill Meteor's 'one update per ID' policy
        _.each(users, function (user) {
          Meteor.users.update({_id:user}, update)
        })
      } else {
        // On the server we can leverage MongoDB's $in operator for performance
        Meteor.users.update({_id:{$in:users}}, update, {multi: true})
      }
    }
    catch (ex) {
      if (ex.name === 'MongoError' && isMongoMixError(ex.errmsg || ex.err)) {
        throw new Error ("Roles error: Can't mix grouped and non-grouped roles for same user")
      }

      throw ex;
    }
  },
  userIsInRole: function (user, roles, group){
    if (!user) return false;
    if (!roles) return false;
    if (!group) return false;
    else{
      if ('string' !== typeof group) return false
      if ('$' === group[0]) return false

      // convert any periods to underscores
      group = group.replace(/\./g, '_')

      // ensure array to simplify code
      if (!_.isArray(roles)) {
        roles = [roles]
      }

      if ('object' === typeof user) {
        const userRoles = user.roles
        if (_.isArray(userRoles)) {
            // console.log("USER IS IN ROLE 1", _.some(roles, function (role) {
            //   return _.contains(userRoles, role)
            // }), user, roles, group);
          return _.some(roles, function (role){
            return _.contains(userRoles, role)
          })
        } else if (userRoles && 'object' === typeof userRoles) {
          // roles field is dictionary of groups
          // console.log("USER IS IN ROLE 2", _.isArray(userRoles[group]) && _.some(roles, function (role) {
          //   return _.contains(userRoles[group], role)
          // }), user, roles, group);
          return _.isArray(userRoles[group]) && _.some(roles, function (role) {
            return _.contains(userRoles[group], role)
          });
        }

        // missing roles field, try going direct via id
        // console.log("USER IS IN ROLE 3", !!Meteor.users.findOne({_id: user._id, ['roles.'+group]: {$in: roles}}, {fields: {_id: 1}}), user, roles, group);
        return !!Meteor.users.findOne({_id: user._id, ['roles.'+group]: {$in: roles}}, {fields: {_id: 1}});
      } else if ('string' === typeof user) {
        // console.log("USER IS IN ROLE 4", !!Meteor.users.findOne({_id: user, ['roles.'+group]: {$in: roles}}, {fields: {_id: 1}}), user, roles, group);
        return !!Meteor.users.findOne({_id: user, ['roles.'+group]: {$in: roles}}, {fields: {_id: 1}});
      }else{
        // console.log("USER IS IN ROLE 5", false, user, roles, group);
        return false;
      }

    }
  },
}


SystemRoles.defaultRoleGroup = ['viewer'];
SystemRoles.defaultAdminRole = ['admin'];
SystemRoles.defaultsRoleGroups = [
  { id: 'admin', name: 'Admin', rights: SystemRoles.defaults.appadmin},
  { id: 'editor', name: 'Editor', rights: SystemRoles.defaults.appuser},
  { id: 'viewer', name: 'Viewer', rights: SystemRoles.defaults.appvisitor} //for normal users
];

if(Meteor.isClient){
  Template.registerHelper("SystemRoles", function(){
    return SystemRoles;
  });
}

if(Meteor.isDevelopment){
  if(!global.DEV) global.DEV = {};
  global.DEV.SystemRoles = SystemRoles;
}
