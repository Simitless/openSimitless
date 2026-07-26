import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { UpdateFunctions } from '/imports/tools/methodsUpdate.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Applications } from '/imports/database/collections/applications.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsProducs.js");

export const ProductFunctions = {
  insertnewProduct: async function (callerId, userId, appId, productName) {
    SimLog.path({callerId, userId, appId, productName});
    check(appId, Match.DocumentId);
    check(productName, String);

    const application = Applications.findOne({_id: appId});
    const modDate = (new Date()).toISOString();

    if(application){
      const newId = Products.insert({
        name: productName,
        appId: appId,
        orgId: application.orgId,
        avail: false,
        on:  modDate,
        by: userId,
        mod: modDate,
        modby: callerId,
        roles: {
          [application.orgId]: SystemRoles.defaults.orguser,
          [appId]: SystemRoles.defaults.appuser,
        }
      });
      await UpdateFunctions.addSetting(callerId, userId, "application", appId, "products", newId);
      return newId;
    }
  },
  deleteProduct: async function (callerId, userId, prodId) {
    SimLog.path({callerId, userId, prodId});
    //TODO make it so that it's not possible to delete plans with current customers
    var prodObject = Products.findOne({_id: prodId}); //find object
    if(prodObject){
      if(Meteor.isServer){ //TODO unsubscribe current customers
        Meteor.call("deleteStripeProduct", prodId); // delete price points in stripe system
      }
      await UpdateFunctions.removeSetting(callerId, userId, "application", prodObject.appId, "products", prodId); // if there is no parent, this is a root object, remove from application
      Products.remove(prodId); //delete product
    }
  },
  subscribeProduct: function (callerId, userId, prodId, priceId) {
    SimLog.path({callerId, userId, prodId, priceId});
    check(prodId, String);
    check(priceId, String);
    check(userId, String);

    //TODO send request to join/notification to admin group of given org if necessary
    var prod = Products.findOne({_id: prodId},{fields: {orgId: 1, appId: 1}});
    if(prod){
      return ProductSub.insert({
        prodId: prodId,
        priceId: priceId,
        orgId: prod.orgId,
        appId: prod.appId,
        userId: userId,
        billUsr: userId,
      });
    }else throwError(5085);
  },
  delegateProductBilling: function(callerId, userId, prodId){
    SimLog.path({callerId, userId, prodId});
    const user = Meteor.users.findOne({_id: userId},{fields: {_id: 1}});
    if(user){
      var prod = Products.findOne({_id: prodId},{fields:{_id:1}});
      if(prod){
        ProductSub.update({_id: prodId}, {$set: {billUsr: userId }});
      }
    }
  },
  cancelSubReq: function (callerId, userId, prodSubReqId) {
    SimLog.path({callerId, userId, prodSubReqId});

    SimLog.debug("cancel product", prodSubReqId, "TODO UPDATE STRIPE SUBSCRIPTION");
    const sub = ProductSub.findOne({_id: prodSubReqId, $or: [{billUsr: userId},{userId: userId}]});
    if(sub){
      if(sub.stripe){
        try{
          Meteor.call("deleteProductStripeCustomer", sub._id); // update stripe subscription
        }catch(error){
          if(error && error.error == 5070 && error.details && error.details.message && error.details.message.startsWith("No such customer")){
            ProductSub.remove({_id: sub._id});
          }else throw error;
        }
        ProductSub.update({_id: sub._id}, {$set: {cancel: true}});
      }else{
        ProductSub.remove({_id: sub._id});
      }
    }
  },
  removeProductRole: function(callerId, userId, prodId, code, group){
    SimLog.path({callerId, userId, prodId, code, group});

    const fieldCode =  "roles."+group;
    const push = {};
    const now = (new Date()).toISOString();
    push.history = {on: now, action:"add", by: userId};
    DottedFields.set(push.history, fieldCode, DottedFields.get(Products.findOne({_id: prodId}), fieldCode));
    Products.update({_id: prodId}, {$pull: {[fieldCode]: code}, $set: {"mod": now}, $push: push});
  },
  addProductRole: function(callerId, userId, prodId, code, group){
    SimLog.path({callerId, userId, prodId, code, group});

    const fieldCode =  "roles."+group;
    // TODO check that group is not simitless, for security reasons and check that the user can do that...
    const push = {};
    const now = (new Date()).toISOString();
    push.history = {on: now, action:"add", by: userId};
    DottedFields.set(push.history, fieldCode, DottedFields.get(Products.findOne({_id: prodId}), fieldCode));
    Products.update({_id: prodId},{$addToSet: {[fieldCode]: code}, $set: {"mod": now}, $push: push});
  },
  updateProductImage(callerId, userId, prodId, details){
    SimLog.path({callerId, userId, prodId, details});
    check(prodId, String);
    check(details, Object);

    if(Meteor.isServer){
      const product = Products.findOne({ _id: prodId}, {fields: {icon: 1, orgId: 1}});
      if(product && product.icon){
        import('/imports/tools/uploadZone/server/fileTools.js').then(({ FileToolsServer })=>{
          FileToolsServer.removeS3Document(product.orgId, product.icon);
        });
      }
    }
    if(details){
      return Products.update({ _id: prodId}, {$set: { icon: details, mod: (new Date()).toISOString(), modby: Meteor.userId() }});
    }else{
      return Products.update({ _id: prodId}, {$unset: {icon: details}, $set: {mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }
  }
}

Meteor.methods({
  insertnewProduct: async function (appId, productName) {
    SimLog.path({appId, productName});
    check(appId, Match.DocumentId);
    SystemRoles.checkHasRight('create', 'product', appId, Meteor.user(), 315);

    return await ProductFunctions.insertnewProduct(Meteor.userId(), Meteor.userId(), appId, productName);
  },
  deleteProduct: async function (prodId) {
    SimLog.path({prodId});
    check(prodId, Match.DocumentId);
    SystemRoles.checkHasRight('delete', 'product', prodId, Meteor.user(), 316);

    return await ProductFunctions.deleteProduct(Meteor.userId(), Meteor.userId(), prodId);
  },
  subscribeProduct: function (prodId, priceId) {
    SimLog.path({prodId, priceId});
    check(prodId, String);
    check(priceId, String);
    SystemRoles.checkLogged();

    return ProductFunctions.subscribeProduct(Meteor.userId(), Meteor.userId(), prodId, priceId);
  },
  delegateProductBilling: function(prodId, userId){
    SimLog.path({prodId, userId});
    check(prodId, String);
    check(userId, String);
    SystemRoles.checkLogged();

    return ProductFunctions.delegateProductBilling(Meteor.userId(), Meteor.userId(), prodId, userId);
  },
  cancelSubReq: function (prodSubReqId) {
    SimLog.path({prodSubReqId});
    check(prodSubReqId, String);
    SystemRoles.checkLogged();
    SimLog.debug("cancel product", prodSubReqId, "TODO UPDATE STRIPE SUBSCRIPTION");
    return ProductFunctions.cancelSubReq(Meteor.userId(), Meteor.userId(), prodSubReqId);
  },
  removeProductRole: function(prodId, code,  group){
    SimLog.path({prodId, code,  group});
    check(prodId, String);
    check(code, String);
    check(group, String);
    SystemRoles.checkHasRight('edit', 'product', prodId, Meteor.user(), 317);

    return ProductFunctions.removeProductRole(Meteor.userId(), Meteor.userId(), prodId, code, group);
  },
  addProductRole: function(prodId, code,  group){
    SimLog.path({prodId, code,  group});
    check(prodId, String);
    check(code, String);
    check(group, Match.Where(function(g){
      check(g, String);
      return "simitless" != g;
      //TODO, check group matches prodId app
    }));
    SystemRoles.checkHasRight('edit', 'product', prodId, Meteor.user(), 318);

    return ProductFunctions.addProductRole(Meteor.userId(), Meteor.userId(), prodId, code, group);
  },
  updateProductImage(prodId, details){
    SimLog.path({prodId,details});
    check(prodId, String);
    check(details, Object);
    SystemRoles.checkHasRight('edit', 'product', prodId, Meteor.user(), 319);
    return ProductFunctions.updateProductImage(Meteor.userId(), Meteor.userId(),prodId, details);
  }
});
