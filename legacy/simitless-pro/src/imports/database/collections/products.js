// import { Products, ProductsHistory, ProductSub } from '/imports/database/collections/products.js';
import { Mongo } from 'meteor/mongo';

export const Products = new Mongo.Collection('products');
export const ProductsHistory = new Mongo.Collection('products_history');

export const ProductSub = new Mongo.Collection('productsubscriptions');

if(Meteor.isServer){
  import setupCollection from './tools/setup.js';
  [Products, ProductsHistory, ProductSub].forEach(setupCollection);
}

if(Meteor.isClient){
  import { Template } from 'meteor/templating';

  Products.hasActive = function (appId) { //hasActiveProducts
    return Products.findOne({ appId: appId, avail: true }, { _id: 1 });
  }

  Products.getName = function(app, prodId){ //productName
    const prod = Products.findOne({_id: prodId});
    if(prod)
      return s.prune(Locale.field(prod, 'name', app), 50);
  }

  ProductSub.isUserSubscribedToPricing = function(userId, productId, pricingId){ //isSubscribedToProductPricing
    const filters = {userId: userId, prodId: productId, $or:[ {end: {$exists: false}}, {end: null}, {end: false}, {end: {$lt: (new Date()).toISOString()}}]};
    if(pricingId) filters.priceId = pricingId;
    return ProductSub.find(filters).count()>0;
  }

  Products.getIcon = function(product, large){ //productIcon
    if(product && product.icon && (product.icon.url || product.icon.tn)){
      if(large === true || large === "large" || !product.icon.tn || product.icon.tn.length <= 0){
        return product.icon.url;
      }else{
        return product.icon.tn[0].url;
      }
    }else{
      return `//${Meteor.settings.public.servers.assets}/img/icons/product${product && product.on && ((product.on.substr(21,2))%12 +1) || 7}.png`;
    }
  }

  Template.registerHelper("notDeleted", function(object){ //notDeleted
    return _.filter(object, function(o){return !o.deleted;});
  });

  Template.registerHelper("Products", ()=>Products);
  Template.registerHelper("ProductSub", ()=>ProductSub);
}



if(Meteor.isServer || Meteor.isDevelopment) {
  if(!global.DEV) global.DEV = {};
  global.DEV.Products = Products;
  global.DEV.ProductsHistory = ProductsHistory;
  global.DEV.ProductSub = ProductSub;
}
