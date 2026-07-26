import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Products } from '/imports/database/collections/products.js';
import { Applications } from '/imports/database/collections/applications.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import '/imports/app/licence/client/blazeLicenceHelpers.js';
import '/imports/app/client/appaccess.js';
import '/imports/components/client/loadingSentence.js';
import './legalApp.html';

//console.log("LOAD legalApp.js");

Template.legal.onCreated(function(){
  this.autorun(()=>{
     if(Router.getParam("productId")){
        Meteor.subscribeTemplate(this, "product.view", Router.getParam("productId"));
     }
  });
});


Template.legal.helpers({
  legalData: function(){
    if(Router.getParam("appUrlId")){
      const app = Applications.findFromUrlId(Router.getParam("appUrlId"));
      if(app){
        const workspace = Workspaces.findOne({_id: app.orgId});
        const prods = Products.find({appId: app._id, avail: true });
        if(workspace){
          var resp = Meteor.users.findOne({_id: workspace.billUsr});
        }
        if(Router.getParam("productId")){
          var prod = Products.findOne({_id: Router.getParam("productId")});
        }
        return {
          app: app,
          workspace: workspace,
          resp: resp,
          prod: prod,
          prods: prods
        }
      }
    }
  },
});
