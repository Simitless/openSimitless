import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './applyVoucher.html';

Template.applyVoucher.onCreated(function(){
  this.couponDetails = new ReactiveVar(null);
});


Template.applyVoucher.events({
  'submit .event_voucherForm': function(event, template){
    stopEvent(event, template, this);
    const submitButton = template.$(event.target.submitButton);
    submitButton.html('<i class="fas fa-spinner fa-pulse"></i>');
    template.couponDetails.set(null);
    Meteor.callWithLock("getCouponDetails", event.target.voucherCode.value, (error, result) => {
      if(!processError(error,292) && result){
        template.couponDetails.set(result);
        submitButton.html('<i class="far fa-check-circle fa-lg text-success"></i>');
      }else{
        template.couponDetails.set(null);
        submitButton.html('<i class="far fa-check-circle fa-lg text-danger"></i>');
      }
    });
  },
  'click .event_applyCoupon': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("applyCoupon", template.data.workspace._id, template.couponDetails.get(), function(error, result){
      processError(error,293);
      template.data.close && template.data.close();
    });
  }
});
