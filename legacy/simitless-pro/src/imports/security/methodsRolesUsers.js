import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsRolesUsers.js");

// export const
export const RolesFunctions = {
  addRight: function (callerId, userId, rightCodes, roleGroupId) { // userId and rightCodes is either array or string
    SimLog.path({callerId, userId, userId, rightCodes, roleGroupId});
    check(userId, String);
    check(rightCodes, Match.OneOf(String, [String]));
    check(roleGroupId, String);

    const user = Meteor.users.findOne({$or: [{_id: userId}, {username: userId}, {"emails.address": userId.toLowerCase()}]}, {fields: {username: 1, roles: 1, roleGroup: 1}});
    const caller = (userId==callerId)? user : Meteor.users.findOne({_id: callerId}, {fields: {username: 1, roles: 1, roleGroup: 1}});

    // console.log("CHECK RIGHTS",
    //   (SystemRoles.hasRight("rights", ["org","app"], roleGroupId, caller) && roleGroupId != 'simitless'),
    //   (SystemRoles.isInSystemRole(caller, ['simitless-rights']) && roleGroupId =="simitless"),
    //   (SystemRoles.isInSystemRole(caller, ['simitless-impersonate']) && roleGroupId != 'simitless')
    // );

    if(user){
      if(caller && (
          (SystemRoles.hasRight("rights", ["org","app"], roleGroupId, caller) && roleGroupId != 'simitless') ||
          (SystemRoles.isInSystemRole(caller, ['simitless-rights']) && roleGroupId =="simitless") ||
          (SystemRoles.isInSystemRole(caller, ['simitless-impersonate']) && roleGroupId != 'simitless'))
      ){
        SystemRoles.addRights(user._id, rightCodes, roleGroupId); //TODO add roles dependencies
      }else throwError(5100);
    }else throwError(5110, {identifier: userId});
  },
  addRightToUser: function(userId, roleCodes, roleGroupId){
    if(roleCodes && _.isArray(roleCodes) && roleCodes.length > 0){
      return SystemRoles.addRights(userId, roleCodes, roleGroupId);
    }
  },
  removeRight: function (callerId, userId, rightCodes, roleGroupId) { // userId and rightCodes is either array or string
    SimLog.path({callerId, userId, userId, rightCodes, roleGroupId});
    check(userId, String);
    check(rightCodes, Match.OneOf(String, [String]));
    check(roleGroupId, String);

    const user = Meteor.users.findOne({$or: [{_id: userId}, {username: userId}, {"emails.address": userId.toLowerCase()}]}, {fields: {username: 1, roles: 1, roleGroup: 1}});
    const caller = (userId==callerId)? user : Meteor.users.findOne({_id: callerId}, {fields: {username: 1, roles: 1, roleGroup: 1}});

    if(user){
      if(caller && roleGroupId != 'simitless' && SystemRoles.hasRight('rights', ['org', 'app'], roleGroupId, caller, 381)){
        if(!SystemRoles.isInSystemRole(caller, ['simitless-impersonate']) && callerId == user._id && (rightCodes == 'org-rights' || !!~rightCodes.indexOf('org-rights') || rightCodes == 'app-rights' || !!~rightCodes.indexOf('app-rights')  || rightCodes == 'org-view' || !!~rightCodes.indexOf('org-view') || rightCodes == 'app-view' || !!~rightCodes.indexOf('app-view'))){
          throwError(5104);
        }else{
          SystemRoles.removeRights(user, rightCodes, roleGroupId);
        }
      }else if(caller && SystemRoles.isInSystemRole(caller,['simitless-rights']) ){
        SystemRoles.removeRights(user, rightCodes, roleGroupId);
      }else if(caller && SystemRoles.isInSystemRole(caller,['simitless-rights']) ){
        if(roleGroupId == "simitless" && user && user.username == 'admin'){
          throwError(5103);
        }else if(callerId == user._id && (rightCodes == 'simitless-rights' || !!~rightCodes.indexOf('simitless-rights') )){
          throwError(5104);
        }else{
          SystemRoles.removeRights(user, rightCodes, roleGroupId);
        }
      }else if(callerId == user._id){
        SystemRoles.removeRights(user, rightCodes, roleGroupId);
      }else throwError(5100);
    }else throwError(5110, {identifier: userId});
  },

  addRole: function (callerId, userId, roleCodes, roleGroupId) { // userId and roleCodes is either array or string
    SimLog.path({callerId, userId, userId, roleCodes, roleGroupId});
    check(userId, String);
    check(roleCodes, Match.OneOf(String, [String]));
    check(roleGroupId, String);

    const user = Meteor.users.findOne({$or: [{_id: userId}, {username: userId}, {"emails.address": userId.toLowerCase()}]}, {fields: {username: 1, roles: 1, roleGroup: 1}});
    const caller = (userId==callerId)? user : Meteor.users.findOne({_id: callerId}, {fields: {username: 1, roles: 1, roleGroup: 1}});

    // console.log("CHECK RIGHTS",
    //   (roleGroupId != 'simitless' && SystemRoles.hasRight("rights", ["org","app"], roleGroupId, caller)),
    //   (roleGroupId =="simitless" && SystemRoles.isInSystemRole(caller, ['simitless-rights'])),
    //   (roleGroupId != 'simitless' && SystemRoles.isInSystemRole(caller, ['simitless-impersonate']))
    // );

    if(user){
      if(caller && (
          (roleGroupId != 'simitless' && SystemRoles.hasRight("rights", ["org","app"], roleGroupId, caller)) ||
          (roleGroupId =="simitless" && SystemRoles.isInSystemRole(caller, ['simitless-rights'])) ||
          (roleGroupId != 'simitless' && SystemRoles.isInSystemRole(caller, ['simitless-impersonate'])))
      ){
        RolesFunctions.addRoleToUser(user._id, roleCodes, roleGroupId);
      }else throwError(5100);
    }else throwError(5110, {identifier: userId});
  },
  addRoleToUser: function(userId, roleCodes, roleGroupId){
    if(roleCodes){
      if(_.isArray(roleCodes) && roleCodes.length > 0){
        Meteor.users.update({_id: userId}, {$addToSet: {['roleGroup.'+roleGroupId]: { $each: roleCodes} }});
      }else{
        Meteor.users.update({_id: userId}, {$addToSet: {['roleGroup.'+roleGroupId]: roleCodes }});
      }
    }
  },
  removeRole: function (callerId, userId, roleCodes, roleGroupId) { // userId and roleCodes is either array or string
    SimLog.path({callerId, userId, userId, roleCodes, roleGroupId});
    check(userId, String);
    check(roleCodes, Match.OneOf(String, [String]));
    check(roleGroupId, String);

    const user = Meteor.users.findOne({$or: [{_id: userId}, {username: userId}, {"emails.address": userId.toLowerCase()}]}, {fields: {username: 1, roles: 1, roleGroup: 1}});
    const caller = (userId==callerId)? user : Meteor.users.findOne({_id: callerId}, {fields: {username: 1, roles: 1, roleGroup: 1}});

    if(user){
      const roleCodesArray = _.ensureArray(roleCodes);
      if(roleCodesArray && roleCodesArray.length > 0){
        if(caller && roleGroupId != 'simitless' && SystemRoles.hasRight('rights', ['org', 'app'], roleGroupId, caller, 380)){
          Meteor.users.update({_id: user._id}, {$pull: {['roleGroup.'+roleGroupId]: {$in: roleCodesArray}}});
        }else if(caller && SystemRoles.isInSystemRole(caller,['simitless-rights']) ){
          Meteor.users.update({_id: user._id}, {$pull: {['roleGroup.'+roleGroupId]: {$in: roleCodesArray}}});
        }else if(caller && SystemRoles.isInSystemRole(caller,['simitless-rights']) ){
          if(roleGroupId == "simitless" && user && user.username == 'admin'){
            throwError(5103);
          }else{
            Meteor.users.update({_id: user._id}, {$pull: {['roleGroup.'+roleGroupId]: {$in: roleCodesArray}}});
          }
        }else if(callerId == user._id){
          Meteor.users.update({_id: user._id}, {$pull: {['roleGroup.'+roleGroupId]: {$in: roleCodesArray}}});
        }else throwError(5100);
      }
    }else throwError(5110, {identifier: userId});
  },
}

Meteor.methods({
  addRight: function (userId, rightCodes, roleGroupId) { // userId and rightCodes is either array or string
    SimLog.path({userId, rightCodes, roleGroupId});
    check(userId, String);
    check(rightCodes, Match.OneOf(String, [String]));
    check(roleGroupId, String);

    return RolesFunctions.addRight(Meteor.userId(), userId, rightCodes, roleGroupId);
  },
  removeRight: function (userId, rightCodes, roleGroupId) { // userId and rightCodes is either array or string
    SimLog.path({userId, rightCodes, roleGroupId});
    check(userId, String);
    check(rightCodes, Match.OneOf(String, [String]));
    check(roleGroupId, String);

    return RolesFunctions.removeRight(Meteor.userId(), userId, rightCodes, roleGroupId);
  },
  addRole: function (userId, roleCodes, roleGroupId) { // userId and roleCodes is either array or string
    SimLog.path({userId, roleCodes, roleGroupId});
    check(userId, String);
    check(roleCodes, Match.OneOf(String, [String]));
    check(roleGroupId, String);

    return RolesFunctions.addRole(Meteor.userId(), userId, roleCodes, roleGroupId);
  },
  removeRole: function (userId, roleCodes, roleGroupId) { // userId and roleCodes is either array or string
    SimLog.path({userId, roleCodes, roleGroupId});
    check(userId, String);
    check(roleCodes, Match.OneOf(String, [String]));
    check(roleGroupId, String);

    return RolesFunctions.removeRole(Meteor.userId(), userId, roleCodes, roleGroupId);
  },
});
