import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ProductFunctions } from '/imports/sell/product/methodsProducts.js';
import { ProductSub } from '/imports/database/collections/products.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD userMethods.js");

// export const
export const UserFunctions = {  //import { UserFunctions } from '/imports/user/userMethods.js';
  deleteUser: function (callerId, userId) {
    SimLog.path({callerId, userId});

    ProductSub.find({$or: [{billUsr: userId}, {userId: userId}], "stripe.subscriptions.data.0.status": "active", cancel: {$ne: true}, "stripe.deleted": {$ne: true}}).forEach((sub)=>{
      ProductFunctions.cancelSubReq(callerId, userId, sub._id);
    });

    Meteor.users.remove({_id: userId});
  },
  updateAvatar(callerId, userId, details){
    SimLog.path({callerId, userId, details});
    check(details, Match.Maybe(Object));

    if(Meteor.isServer){
      const user = Meteor.users.findOne({ _id: userId}, {fields: {"profile": 1}});
      if(user && user.profile && user.profile.avatar){ // only delete files, not gravatar as we don't store them
        import('/imports/tools/uploadZone/server/fileTools.js').then(({ FileToolsServer })=>{
          FileToolsServer.removeS3Document("user", user.profile.avatar);
        });
      }
    }
    if(details && details.tn && details.tn && details.tn[0] && details.tn[0].url){ // for stored file, we get the file descriptions from slingshot
      return Meteor.users.update(userId, {$set: { "profile.avatar": details, "profile.avatarUrl": details.tn[0].url}});
    }else if(details && details.url){ // for gravatar, we only ge the url
      return Meteor.users.update(userId, {$set: {"profile.avatarUrl": details.url}});
    }else {
      return Meteor.users.update(userId, {$unset: {"profile.avatar": null, "profile.avatarUrl": null}});
    }
  }
}

Meteor.methods({
  deleteUser: function () {
    SimLog.path({});
    SystemRoles.checkLogged();

    const user = Meteor.user();
    if(user){
      if(! (_.union(SystemRoles.getGroupsForUser(user, "org-billing"), SystemRoles.getGroupsForUser(user, "org-rights")).length > 0)){
        return UserFunctions.deleteUser(user._id, user._id);
      }
    }
  },
  updateAvatar(details){
    SimLog.path({details});
    check(details, Match.Maybe(Object));
    SystemRoles.checkLogged();

    const userId = Meteor.userId();
    if(userId){
      return UserFunctions.updateAvatar(userId, userId, details);
    }
  }
});
