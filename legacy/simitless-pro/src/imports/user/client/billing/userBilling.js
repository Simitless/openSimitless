import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { Applications } from '/imports/database/collections/applications.js';
import '/imports/components/client/loadingSentence.js';
import './security/verifiedUser.js';
import './workspaceBilling.js';
import './productBilling.js';
import './userBilling.html';

//console.log("LOAD userBilling.js");

Template.userBilling.onCreated(function(){
  Meteor.subscribeTemplate(this, "workspaces.billing");
});


Template.userBilling.helpers({
  //workspaces helpers
    getWorkspacesBillingResponsible: function(userId){
      return Workspaces.find({billUsr: userId}).fetch();
    },

  //subscriptions helpers
    getSubscriptionBillingResponsible: function(userId){
      return ProductSub.find({$or: [{billUsr: userId}, {userId: userId}, {newbillUsr: userId}]}, {sort:{stripe: -1, "stripe.status": 1, "stripe.created": 1}}); // cancel: {$ne: true}
    },
    getSubContent: function(subscription){
      const product = Products.findOne({_id: subscription.prodId});
      if(product && product.stripe){
        const app = Applications.findOne({_id: product.appId});
        if(app){
          return {
            workspace: Workspaces.findOne({_id: app.orgId}),
            app: app,
            product: product,
            subscription: subscription,
          };
        }else{
          console.warn("app not found", subscription, pricing, product);
        }
      }else{
        console.warn("product not found", subscription);
      }
    },
});
