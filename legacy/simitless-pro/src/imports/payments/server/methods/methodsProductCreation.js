import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import throwError from '/imports/tools/throwError.js';
import stripe from '/imports/payments/server/stripe.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.methods({
  createStripeProduct: async function (prodId, amount, currency, interval) {
    SimLog.path({prodId, amount, currency, interval});
    check(prodId, Match.DocumentId);
    check(amount, Number);
    check(currency, String);
    check(interval, String)

    //TODO check input to make sure they correspond to stripe input parameters

    const prod = Products.findOne({_id: prodId});
    const workspace = Workspaces.findOne({_id: prod.orgId});
    const app = Applications.findOne({_id: prod.appId}, {fields: {lang: 1, langs: 1}});
    // const user = Meteor.users.findOne({_id: workspace.billUsr});

    if(prod && workspace && app && workspace.seller && workspace.seller.stripe_user_id){
      const price =  Math.round(amount * 100);
      const curr = currency.toLowerCase();
      const interv = interval.toLowerCase();
      const date = (new Date()).toISOString();

      try{
        const plan = await stripe.plans.create(
          {
            amount: price,
            interval: interv,
            name: Locale.field(prod, 'name', app),
            currency: curr,
            id: prodId+"-"+price+"-"+curr+"-"+interv+"-"+date,
            metadata: { prodId: prodId, orgId: workspace._id, appId: prod.appId },
            statement_descriptor: (workspace.urlid + " " + s.camelcase(Locale.field(prod, 'name', app))).substring(0, 22).toUpperCase(),
          },
          {"stripe_account": workspace.seller.stripe_user_id}
        );

        Products.update({_id: prodId},{$push: {stripe: plan}});
        console.log("stripe price point - ret", JSON.stringify(plan));
      }catch(error){
        throwError(5070, {message: error.message});
      }
    }

    return true;
  },
  deleteStripeProduct: function (prodId) {
    SimLog.path({prodId});
    check(prodId, Match.DocumentId)

    const prod = Products.findOne({_id: prodId});
    const workspace = Workspaces.findOne({_id: prod.orgId});
    // const user = Meteor.users.findOne({_id: workspace.billUsr});

    if(prod && prod.stripe && prod.stripe.length > 0 && workspace && workspace.seller && workspace.seller.stripe_user_id){

      const errors = [];
      for(let i  = 0 ; i < prod.stripe.length; i++){
        try{
          Meteor.call("deleteStripeProductPricePoint", prodId, prod.stripe[i].id)
        }catch(error){
          errors.push(error.message);
        }
      }

      if(errors.length > 0){
        throwError(5070, {message: "Errors occured during product deletion: "+errors.join(" - ")});
      }

      Products.update({_id: prodId},{$unset: {stripe: null}});
      console.log("stripe delete product");

      return true;
    }

    return true;
  },
  deleteStripeProductPricePoint: async function (prodId, planId) {
    SimLog.path({prodId, planId});
    check(prodId, Match.DocumentId);
    check(planId, String)

    const prod = Products.findOne({_id: prodId});
    const workspace = Workspaces.findOne({_id: prod.orgId});
    // const user = Meteor.users.findOne({_id: workspace.billUsr});

    if(prod && prod.stripe && prod.stripe.length > 0 && workspace && workspace.seller && workspace.seller.stripe_user_id){
      try{
        for(let i  = 0 ; i < prod.stripe.length; i++){
          if(prod.stripe[i].id == planId && !prod.stripe[i].deleted){ // if it exists and has not already been deleted

            // unsubscribe everybody right now. Everybody should then get refunded for the time unused.
            ProductSub.find({priceId: planId, cancel: {$ne: true}, "stripe.subscriptions.data.0.status": {$ne: "canceled"}},{_id: 1}).forEach((subscription)=>{
              Meteor.call("cancelProductSubscription", subscription._id, true);
            });

            const ret = await stripe.plans.del(
              planId,
              {stripe_account: workspace.seller.stripe_user_id}
            );
            if(ret && ret.deleted == true)
              Products.update({_id: prodId, "stripe.id": planId},{$set: {"stripe.$.deleted": (new Date()).toISOString() }});

            console.log("stripe delete price points", JSON.stringify(ret));
            break; // no need to loop past the item if identified.
          }
        }
      }catch(error){
        throwError(5070, {message: error.message});
      }

    }
    return true;
  },

  stripeHandshake: function(code, scope, wsId){
    SimLog.path({code, scope, wsId});
    check(code, String);
    check(scope, String);
    check(wsId, Match.DocumentId);

  //TODO check this user has the right to do that, to avoid URL injection

    const workspace = Workspaces.findOne({_id: wsId});
    console.log("Handshake - existing workspace.seller", !!workspace , ((workspace)? workspace.seller: workspace) );

    if(workspace){
      if(!workspace.seller || workspace.seller.code != code){

        //if workspace was linked previously, need to deregister before completing handshake
        // if( workspace.seller && workspace.seller.code != code && workspace.seller.stripe_user_id){
        //   try {
        //     const responseContent = HTTP.post(
        //         "https://connect.stripe.com/oauth/deauthorize", {
        //             params: {
        //                 client_secret:  Meteor.settings.Stripe.secretKey,
        //                 client_id:  	  Meteor.settings.Stripe.client_id,
        //                 stripe_user_id: workspace.seller.stripe_user_id
        //             }
        //         }).content;
        //
        //     const parsedResponse = JSON.parse(responseContent);
        //
        //     SimLog.debug("parsedResponse", parsedResponse);
        //
        //     if(parsedResponse.stripe_user_id == workspace.seller.stripe_user_id){
        //       Workspaces.update({_id: wsId}, {$unset: {seller: null}} );
        //     }else{
        //       throwError(5070,{message: "OAuth failure. " + parsedResponse.stripe_user_id + " is not linked to the platform."});
        //       return false;
        //     }
        //   } catch (err) {
        //       throwError(5070,{message: "OAuth failure. " + err.message), response: err.response});
        //       return false;
        //   }
        //   SimLog.debug("old hanshake unlinked");
        // }

        try {
          const responseContent = HTTP.post(
              "https://connect.stripe.com/oauth/token", {
                  params: {
                      client_secret: Meteor.settings.Stripe.secretKey,
                      code:          code,
                      grant_type: 	'authorization_code',
                  }
              }).content;

          const parsedResponse = JSON.parse(responseContent);
          parsedResponse.since = (new Date()).toISOString();
          parsedResponse.code = code;
          parsedResponse.scope = scope;
          parsedResponse.by = Meteor.userId();

          console.log("parsedResponse", JSON.stringify(parsedResponse));

          if(parsedResponse.stripe_user_id){
            console.log("stripe_user_id", parsedResponse.stripe_user_id);
            Workspaces.update({_id: wsId}, {$set: {seller: parsedResponse}} );
          }
        } catch (err) {
            throwError(5070,{message: "OAuth failure. " + err.message, response: err.response});
        }
      }else{
        console.log("already used hanshake");
      }
    }else{
      console.log("no workspace code");
    }

  },
  //deauthorise method when workspace is deleted: https://stripe.com/docs/connect/reference#get-authorize-request
  stripeDeauthorize: function(wsId){
    SimLog.path({wsId});
    check(wsId, Match.DocumentId);

  //TODO check this user has the right to do that, to avoid URL injection

  //TODO ensure that there's no products remaining for sale.

    var workspace = Workspaces.findOne({_id: wsId});
    console.log("Handshake - existing workspace.seller", workspace , ((workspace)? workspace.seller: workspace) );

    if(workspace){
      if(workspace.seller && workspace.seller.code){
        var products = Products.find({orgId: workspace._id},{fields: {_id: 1}}).fetch();
        for(let i = 0; i < products.length; i++){
          Meteor.call("deleteStripeProduct", products[i]._id);
        }

        try {
          var responseContent = HTTP.post(
              "https://connect.stripe.com/oauth/deauthorize", {
                  params: {
                    client_secret: Meteor.settings.Stripe.secretKey,
                    client_id: 	Meteor.settings.public.Stripe.client_id,
                    stripe_user_id: workspace.seller.stripe_user_id
                  }
              }).content;

          var parsedResponse = JSON.parse(responseContent);

          console.log("parsedResponse", JSON.stringify(parsedResponse));

          if(parsedResponse.stripe_user_id == workspace.seller.stripe_user_id){
            Workspaces.update({_id: wsId}, {$unset: {seller: null}} );
            return true;
          }else{
            throwError(5071, {stripe_user_id: parsedResponse.stripe_user_id});
          }
        } catch (err) {
            throwError(5070, {message:  err.message, response: err.response});
        }
      }
    }else{
      console.log("no workspace code");
      return false;
    }
  },
});
