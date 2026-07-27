import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Products } from '/imports/database/collections/products.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/components/client/loadingSentence.js';
import './productList.html';
import './productList.css';
import '/imports/style/imageEffects.css';
import '/imports/style/tiled-wall.css';

//console.log("LOAD productList.js");

Template.productListLoader.onCreated(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    this.productsLoaded = this.subscribe("app.products", context && context.app && context.app._id || Router.getParam("appUrlId"));
  });
});

Template.productListLoader.helpers({
  productContent: function(app){
    const filters = {appId: app._id};
    // show only the available products to peole that cannot change them
    if(!SystemRoles.hasRight("edit", "product", app._id, Meteor.user())){
      filters.avail = true;
    }
    // console.log("productContent",  app._id, Products.find(filters, {sort: {order: 1}}));
    return Products.find(filters, {sort: {order: 1}});
  },
});

Template.productlist.events({
  'click .event_createNewProductOffering': async function(event, template){
    stopEvent(event, template, this);
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt({
      size: 'small',
      title: Locale.translate('prod_name_product'),
      backdrop: undefined,
      callback: (productName) => {
        if(productName){
          Meteor.callWithLock("insertnewProduct", template.data.app._id, productName, function (error, result){
            if(!processError(error,278) && result) Router.go("/a/"+template.data.app.urlid+"/product/"+result+"/edit");
          });
        }
      }
    });
  }
});
