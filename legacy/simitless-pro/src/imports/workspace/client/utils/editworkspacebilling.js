import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Quotas } from '/imports/tools/quotas/';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Users from '/imports/tools/users.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import slidePanel from '/imports/tools/client/slidePanel/';

import '/imports/workspace/client/utils/referrerEdition.js';

import '/imports/security/client/noaccess.js';
import './editworkspacebilling.html';
import './editworkspacebilling.css';
import './pricing.scss';
import './pricing.css';
import './pricingfaq.js';
import './editWorkspaceSliders.js';

//console.log("LOAD editworkspacebilling.js");

Template.editworkspacebilling.onCreated(function(){
  this.planUnits = _.object(Quotas.plans && Quotas.plans.map((p)=>{
    return (p.userquota && ['userquota', p.userquota]) || (p.filesquota && ['filesquota', p.filesquota]) || (p.objectquota && ['objectquota', p.objectquota])
  }) || {objectquota: "10000", filesquota: "10737418240", userquota: "1"}); // standard fallback just in case there's a communication problem

  this.originalValues = (this.data.workspace && _.clone(this.data.workspace.newBilling || this.data.workspace.billing) ) || Quotas.generateBaseValues({lang: (this.data.workspace && this.data.workspace.lang) || Locale.getLanguage()});
  this.newPlan = new ReactiveVar({
    currency: CurrenciesConfig.defaultCurrency((this.data.workspace && this.data.workspace.lang) || Locale.getLanguage()),
    frequency: 12,
    free: Quotas.generateBaseFree()
  });
  // this.autorun(()=>{ console.log("TEMPLATE DATA", Template.currentData());});
  // this.autorun(()=>{ console.log("NEWPLAN: ", this.newPlan.get());});
  this.resetOriginalValues = ()=>{
    this.newPlan.setInObject({
      objectquota: this.originalValues.objectquota || this.newPlan.curValue.objectquota,
      filesquota: this.originalValues.filesquota || this.newPlan.curValue.filesquota,
      userquota: this.originalValues.userquota || this.newPlan.curValue.userquota,
      currency: (this.originalValues.currency && this.originalValues.currency.toLowerCase()) || this.newPlan.curValue.currency,
      frequency: this.originalValues.frequency || this.newPlan.curValue.frequency,
      free: this.originalValues.free || this.newPlan.curValue.free,
    });
  };
  this.resetOriginalValues();

  this.autorun(()=>{
    const context = Template.currentData();
    if(context.overrideQuotas){
      const setObject = {};
      let performUpdate = false;
      if(!s.isBlank(context.overrideQuotas.objectquota)){
        setObject.objectquota = Math.max(0, (Math.ceil((context.overrideQuotas.objectquota - this.newPlan.curValue.free.objectquota)/this.planUnits.objectquota)*this.planUnits.objectquota) + this.newPlan.curValue.free.objectquota );
        performUpdate = true;
      }
      if(!s.isBlank(context.overrideQuotas.filesquota)){
        setObject.filesquota = Math.max(0, (Math.ceil((context.overrideQuotas.filesquota - this.newPlan.curValue.free.filesquota)/this.planUnits.filesquota)*this.planUnits.filesquota) + this.newPlan.curValue.free.filesquota );
        performUpdate = true;
      }
      if(!s.isBlank(context.overrideQuotas.userquota)){
        setObject.userquota = Math.max(0, (Math.ceil((context.overrideQuotas.userquota - this.newPlan.curValue.free.userquota)/this.planUnits.userquota)*this.planUnits.userquota) + this.newPlan.curValue.free.userquota );
        performUpdate = true;
      }
      if(!s.isBlank(context.overrideQuotas.frequency)){
        setObject.frequency = (~[1,3,6,12].indexOf(context.overrideQuotas.frequency) && context.overrideQuotas.frequency) || 1;
        performUpdate = true;
      }
      if(!s.isBlank(context.overrideQuotas.expUsers)){
        setObject.expUsers = Math.max(0, parseInt(context.overrideQuotas.expUsers)) || null;//setObject.userquota * 2;
        performUpdate = true;
      }else if(setObject.userquota){
        setObject.expUsers = setObject.userquota * 2;
        performUpdate = true;
      }else{
        setObject.expUsers = null;
        performUpdate = true;
      }

      if(performUpdate)
        this.newPlan.setInObject(setObject);
    }
  });

  // this.autorun(()=>{
  //   console.log("newPlan", this.newPlan.get());
  // })



  // set the currency if there's one in the url
  const hash = Router.getHash();
  if(hash && hash.length > 0 && CurrenciesConfig.currencies.map(c => c.code).indexOf(hash) > -1){
    this.newPlan.setInObject({currency: hash});
  }
});

Template.editworkspacebilling.helpers({
  hasRightOrDoesNotExist: function(workspace){
    return !workspace || (SystemRoles.hasRight('billing', 'org', workspace._id, Meteor.user(), 168));
  },
  percentUse: function(cquota, nquota, curr, noStrike){
    var cp  = Math.round(curr/cquota*100);
    var np  = Math.round(curr/nquota*100);

    if(cp == np){
      if(np == 0)
        return "< 1%";
      else if(cp > 95)
        return "<span class='text-danger'>"+np+"%</span>"
      else
        return np + "%";
    }else{
      if(cp == 0) cp = "< 1";
      if(np == 0) np = "< 1";
      if(noStrike){
        return np+"%";
      }else{
        return "<strike style='color:#B9B9B9;'>"+cp+"%</strike>  "+np+"%";
      }
    }
  },

  planChanged: function(oldBill, newBill){
    // console.log("planChanged?", oldBill,newBill,
    //   newBill.objectquota != oldBill.objectquota ||
    //   newBill.filesquota != oldBill.filesquota ||
    //   newBill.userquota != oldBill.userquota ||
    //   newBill.currency != oldBill.currency ||
    //   newBill.frequency != oldBill.frequency);
    return ((newBill.objectquota != oldBill.objectquota) ||
      (newBill.filesquota != oldBill.filesquota) ||
      (newBill.userquota != oldBill.userquota) ||
      (newBill.currency != oldBill.currency) ||
      (newBill.frequency != oldBill.frequency));
  },
  animateOnChange(value){
    try{
      const template = Template.instance();
      Meteor.setTimeout(()=>{
        const element = template.$('.priceStaticNoChange');
        element.removeClass('priceAnimateOnChange');
        Meteor.setTimeout(()=>{
          element.addClass('priceAnimateOnChange');
        },20);
      },20);
    }catch(error){ /* do nothing as this is just an animation, not an important error*/ }
    return "";
  },
  calcSavings: (undiscounted, discounted)=>{
    return Math.floor(100 - (discounted / undiscounted) * 100);
  }
});

Template.editworkspacebilling.events({
  'click .event_changeCurrency': function(event, template){
    stopEvent(event, template, this);
    template.newPlan.setInObject({currency: this.currency.code});
  },
  'click .event_changeFrequency': function(event, template){
    stopEvent(event, template, this);
    template.newPlan.setInObject({frequency: this.freq});
  },
  'click .event_proceedChangePlanOptions': function(event, template){
    stopEvent(event, template, this);
    if(Accounts.isSignedUp()){ // only signed up users can proceed (not guests)
      var button = template.$(".event_proceedChangePlanOptions");
      var prevButtonContent = deactivatebutton(button);
      reactivatebutton(button, prevButtonContent);

      const workspace = template.data.workspace;
      if(workspace){
        // save content from session variable
        Meteor.callWithLock("saveBillingSuggestion", workspace._id, template.newPlan.get(), async function(error){
          if(!processError(error,353)){
            if(Meteor.userId() == workspace.billUsr){
              if(Router.getQueryParam("back")){
                Router.go("/user/billing?back="+Router.getQueryParam("back")+"&backTitle="+Router.getQueryParam("backTitle"));
              }else{
                Router.go("/user/billing");
              }
            }else{
              const {default: toastr} = await import('/imports/tools/client/toastr.js');
              toastr.success(Locale.translate('ws_billing_user_notified',{workspace_name: workspace.name  || Locale.translate('ws_name_placeholder') }), Locale.translate('ws_billing_user_notified_title'));
              reactivatebutton(button, prevButtonContent);
            }
          }else reactivatebutton(button, prevButtonContent);
        });
      }
    }else{// user is guest
      Router.setQueryParam({ls: 'sign-in'});
    }
  },
  'click .event_openFeedback': function (event, template) {
    stopEvent(event, template, this);
    import('/imports/components/client/feedback.js').then(()=>{
      slidePanel.showPanel('feedbackform');
    });
  },
});
