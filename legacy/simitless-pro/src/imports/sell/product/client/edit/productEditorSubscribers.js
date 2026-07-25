import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import Users from '/imports/tools/users.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/security/client/noaccess.js';
import '/imports/security/client/checklogged.js';
import '/imports/components/client/loadingSentence.js';
import '/imports/user/client/singleUserInfo.js';
import './productEditorSubscribers.html';

//console.log("LOAD productEditorSubscribers.js");

Template.productEditorSubscribers.onCreated(function(){
  Meteor.subscribeTemplate(this, "product.subscribers", this.data.product._id);
});

Template.productEditorSubscribers.helpers({
  subscriptions: ()=>{
    return ProductSub.find({},{sort: {'stripe.subscriptions.data.0.start': -1}});
  },
  getPrice: (product, subscription)=>{
    return _.findWhere(product.stripe, {id: subscription.priceId})
  },
  stringifyEachKey: (object)=>{
    if(object){
      const data = [];
      for (let key in object) {
        data.push(key + ": "+ JSON.stringify(object[key]));
      }
      return data;
    }
  }
});

Template.productEditorSubscribers.events({
  'click .event_unsubscribeNow': function (event, template) {
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('prod_unsub_now_confirm'),
      title: Locale.translate('prod_unsub_now_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('prod_unsub_now_confirm_button'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result) {
        // Meteor.callWithLock("cancelProductSubscription", this.product._id, true);
      }
    });
  },
  'click .event_unsubscribeAtEnd': function (event, template) {
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('prod_unsub_end_confirm'),
      title: Locale.translate('prod_unsub_end_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('prod_unsub_end_confirm_button'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result) {
        Meteor.callWithLock("cancelProductSubscription", this.product._id, false);
      }
    });
  },
  'click .event_showUserProfile': async function (event, template) {
    stopEvent(event, template, this);
    const subUser = this.subUser;
    const { Popups } = await import('/imports/tools/client/popups/');

    await Popups.template(Template.singleUserInfo, {
      data:{
        userId: subUser._id,
      },
      width: 'medium'
    });
    return false;
  }
});
