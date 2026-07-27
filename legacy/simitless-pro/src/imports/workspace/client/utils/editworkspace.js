import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import Confirmation from '/imports/tools/client/confirmation/';
import Users from '/imports/tools/users.js';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import { Quotas } from '/imports/tools/quotas/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/security/client/rightsPanel.js';
import '/imports/security/client/noaccess.js';
import '/imports/security/client/checklogged.js';
import '/imports/components/client/loadingSentence.js';
import '/imports/security/methodsBillingUser.js'; // for latency compensations

import './editworkspacebilling.js';
import './editworkspaceprofile.js';
import './editworkspaceselling.js';
import './editworkspace.html';
import '/imports/style/animate.css';

//console.log("LOAD editworkspace.js");

Template.editworkspace.onCreated(function(){

  if(this.data && this.data.workspace && this.data.workspace.markDel && this.data.workspace.billUsr == Meteor.userId()){
    console.log("RESET MARKDEL on workspace");
    Meteor.call("resetMarkDel", processErrorLoc(432));
  }

  // use a reactiveVar to avoid refreshes when not necessary and isolate the subscription from the details of the workspace record
  this.workspaceUrlId = new ReactiveVar();
  this.autorun(()=>{
    if(Router.getParam("wsUrlId")){
      this.workspaceUrlId.set(Router.getParam("wsUrlId"));
    }else{
      const context = Template.currentData();
      if(context && context.workspace){
        this.workspaceUrlId.set(context.workspace.urlid);
      }
    }
  });

  this.autorun(()=>{
    if(this.workspaceUrlId.get()){
      Meteor.subscribeTemplate(this, "workspace.edit", this.workspaceUrlId.get());
    }
  });
});

Template.editworkspace.helpers({
  convertLegacyBilling: function(workspace){

    //LEGACY BILLING STRUCTURE
    // const legacy = {
    //   "planId": "free",
    //   "options": {
    //     "storage100000": 0,
    //     "storage1000": 0,
    //     "storage100": 0,
    //     "storage10": 1,
    //     "files10000": 0,
    //     "files1000": 0,
    //     "files100": 0,
    //     "files10": 1,
    //     "userpack100": 0,
    //     "userpack10": 0,
    //     "userpack1": 1
    //   },
    //   "objUsage": 6528,
    //   "peakUsrs": 2,
    //   "fileUsage": 13470097,
    //   "currency": "eur"
    // }

    if(workspace && workspace.billing && workspace.billing.options){
      workspace.billing.currency = workspace.billing.currency && workspace.billing.currency.toLowerCase && workspace.billing.currency.toLowerCase() || CurrenciesConfig.defaultCurrency();
      if(!workspace.billing.frequency) workspace.billing.frequency = 1;
      if(!workspace.billing.free) workspace.billing.free = Quotas.generateBaseFree();
    }
    return workspace;
  }
  // currentTab: function(){
  //   switch (Router.getRouteName()) {
  //     case 'vieworg':                 return 'main';
  //     case 'editworkspace':           return 'edit';
  //     case 'orgbilling':              return 'plan';
  //     case 'workspaceselling':        return 'selling';
  //     case 'orgusers':                return 'users';
  //     default:                        return 'main';
  //     // case 'orghistory': return {
  //     //  org: orgdata,
  //     //  tab: "history",
  //     // };
  //   }
  // }
});


Template.editworkspace.events({
  'click .event_openLogin': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({ls: 'sign-in'});
  },
  'click .event_cancelBillingUser': function (event, template) {
    stopEvent(event, template, this);

    new Confirmation({
      message: Locale.translate('invite_billing_user_cancel_confirm'),
      title: Locale.translate('invite_billing_user_cancel_confirm_title'),
      cancelText: Locale.translate('invite_button_keep_invite'),
      okText: Locale.translate('invite_button_cancel'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result) {
        Meteor.callWithLock("cancelBillingUser", template.data.workspace._id, processErrorLoc(433));
      }
    });
  },
  'click .event_acceptBillingUser': function (event, template) {
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('invite_billing_user_accept_confirm'),
      title: Locale.translate('invite_billing_user_accept_confirm_title'),
      cancelText: Locale.translate('invite_button_reject'),
      okText: Locale.translate('invite_button_accept'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result) {
        Meteor.callWithLock("acceptBillingUser", template.data.workspace._id, processErrorLoc(435));
      }
    });
  },
});
