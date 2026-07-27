import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Products } from '/imports/database/collections/products.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/templateImport/';
import '/imports/components/client/loadingSentence.js';
import './product.html';

//console.log("LOAD product.js");

Template.productLoader.onCreated(function(){
  this.autorun(()=>{
    if(Router.getParam("productId")){
      Meteor.subscribeTemplate(this, "product.view", Router.getParam("productId"));
    }
  });
});

Template.productLoader.helpers({
  getApp: function(){
    const product = Products.findOne({_id: Router.getParam("productId")})
    if(product)
      return Applications.findOne({_id: product.appId});
  },
  getProduct: function(){
    return Products.findOne({_id: Router.getParam("productId")});
  },
});


Template.stripePricing.events({
  'click .event_subscribeProduct': function(event,template){
    stopEvent(event, template, this);
    Meteor.callWithLock("subscribeProduct", template.data.product._id, template.data.pricing.id, function(error){
      if(!processError(error,265)){
        Router.go("/user/billing");
      }
    });
  },
});
