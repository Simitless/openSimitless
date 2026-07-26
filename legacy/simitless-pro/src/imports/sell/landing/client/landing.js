import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Session } from 'meteor/session'
import { scrollTo } from '/imports/tools/client/scroll.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Products } from '/imports/database/collections/products.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { Graphs } from '/imports/database/collections/graphs.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Users from '/imports/tools/users.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/tools/client/templateImport/';
import '/imports/tools/uploadZone/client/uploadZone.js';
import '/imports/components/client/loadingSentence.js';
import '/imports/components/client/cookieConsent.js';
import '/imports/components/client/translationSwitch.js';
import '/imports/app/client/appaccess.js';
import '/imports/security/client/checklogged.js';
import './landing.html';
import './landing.scss';
import '/imports/style/real-world.css';

//console.log("LOAD landing.js");

Template.landingLoader.onCreated(function () {
  this.autorun(()=> {
    Meteor.subscribeTemplate(this, "landing.view", Router.getParam("appUrlId"));
  });
});

Template.landingLoader.helpers({
  getLanding: function(app) {
    if(app){
      return LandingsPublished.findOne({appId: app._id });
    }
  },
  getProducts: function (app) {
    return Products.find({ appId: app._id, avail: true }, { sort: { on: 1 } });
  },
});

Template.landingEditLoader.onCreated(function () {
  this.autorun(()=> {
    Meteor.subscribeTemplate(this, "landing.edit", Router.getParam("appUrlId"));
  });
});

Template.landingEditLoader.helpers({
  getLanding: function(app) {
    if(app){
      const landing = Landings.findOne({appId: app._id });

      if(Template.instance().subscription.ready() && !landing && app._id){
        // order creation of page if it does not exist (method on server ensures existence in db first)
        Meteor.callWithLock("createLanding", app._id, processErrorLoc(253));

        return {
          name: Locale.translate('loading'),
          title: Locale.translate('loading')
        };
      }
      return landing;
    }
  },
  getProducts: function (app) {
    return Products.find({ appId: app._id, avail: true }, { sort: { on: 1 } });
  },
});

Template.landingPage.onCreated(function(){
  this.selectedProduct = new ReactiveVar(null);
});


// ========================= landing page helpers ======================//
Template.landingPage.helpers({
  uploadArguments() {
    const landing = Template.instance().data.landing;
    const appId = landing.appId;
    return {
      slingshotDirective: "landingImage",
      authorizationContext: {
        appId: landing.appId,
        wsId: landing.orgId,
      },
      visual: "warning",
      size: "small",
      thumbnail: { quality: 0.5, size: "300x300" },
      compressImage: { quality: 0.5, size: "2500x1600" },
      afterUpload(details) {
        Meteor.callWithLock("updateLandingImage", landing._id, details, async (error) => {
          if(!processError(error,254)){
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('landing_image_uploaded', {details_name : details.name}), Locale.translate('landing_image_uploaded_title'));
          }
        });
      }
    };
  }
});

function valueUpdate(event, template) {
  stopEvent(event, template, this);
  Meteor.callWithLock("updateSetting", "landing", template.data.landing._id, "i18n."+(Session.get("editLang"+template.data.app._id) || template.data.app.lang)+"."+event.currentTarget.attributes["dbfield"].value, event.currentTarget.value, processErrorLoc(255));
}

Template.landingPage.events({
  'focus/blur/change/input .event_valueUpdate': throttleInput(valueUpdate),
  'click .event_toggleShowSection': function (event, template) {
    stopEvent(event, template, this);
    const objectfield = event.currentTarget.attributes["dbfield"].value;
    Meteor.callWithLock("updateSetting", "landing", template.data.landing._id, objectfield, !template.data.landing[objectfield], processErrorLoc(256));
  },
  'click .event_attachChart': async function (event, template) {
    stopEvent(event, template, this);
    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(()=>{ reactiveContext.set(Template.currentData())});
    const { Popups } = await import('/imports/tools/client/popups/');
    template.data.graphPopup = await Popups.template(Template.landingGraphList, {
      data: ()=>{
        const context = reactiveContext.get();
        return {
          app: context.app,
          landing: context.landing
        };
      }, width: "small"
    });
    // Meteor.callWithLock("updateSetting","landing",  this._id, "graph", event.currentTarget.value, processErrorLoc(257));
  },
  'click .event_removeChart': function (event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "landing", template.data.landing._id, "graph", null, processErrorLoc(258));
  },
  'submit .event_subscribeForm': function (event, template) {
    stopEvent(event, template, this);
    const email = (""+(template.$('input#address').val() || "")).trim();
    const planId = template.selectedProduct.get();
    const app = template.data.app;
    const hasEmail = !_.isEmpty(email);

    function goToLocation(){
      if(planId){ // show specific product if selected
        Router.go("/a/" + app.urlid + "/product/" + planId);
      }else{
        if(app.open){ // view open apps
          Router.go("/a/" + app.urlid);
        }else{ // or show products from private apps
          Router.go("/a/" + app.urlid + "/product");
        }
      }
    }

    //enter record for Lead: with email and plan
    if(!hasEmail){
      goToLocation();
    }else{
      Router.setQueryParam({pe: email});
      Meteor.callWithLock("newProspect", app._id, email, planId, (error, isNewUser) => {
        processError(error, 638);
        $('body').fadeOut(500, function () {
          goToLocation();
          Meteor.setTimeout(() => {
            SimLog.timeout(25);
            // new user
            if (isNewUser) {
              // is currently not signed up, logout so that the new email address can eventually be used to sign up with a different account
              if (Accounts.isSignedUp()) {
                Meteor.logout(function() { Router.go('/')});
              }
              Router.setQueryParam({ls: 'sign-in'}); //MAKE SIGN UP // new user will probably want tu sign up not log in
            }else{ // user already exists
              // this is not a new user but they are not signed up, layer an other optional login screen in a popup
              if(!Accounts.isSignedUp()){
                Router.setQueryParam({ls: 'sign-in'});
              }
            }
            $('body').fadeIn(500);
          }, 500);
        });
      }
    );
    }
  },
  'click .scrollto': function(event, template){
    stopEvent(event, template, this);
    scrollTo(event.currentTarget.attributes["href"].value, 1500, "easeInOut");
  },
  'click .event_changeLanguage': async function (event, template) {
    stopEvent(event, template, this);
    Meteor.langPopoverTarget && Meteor.langPopoverTarget.popover('dispose'); Meteor.langPopoverTarget = null;
    const langs = [template.data.app.lang];
    if(template.data.app.langs && template.data.app.langs.length > 0) langs.push(...template.data.app.langs);
    await import('/imports/components/client/languageSelect.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.languageSelect,{data: {langs}, width: "medium"});
  }
});

Template.landingProduct.events({
  'click .event_setPlan': function (event, template) {
    stopEvent(event, template, this);
    template.data.selectProduct.set(template.data.product._id);
    scrollTo("#top", 1500, "easeInOut");
  },
});


Template.landingedit.events({
  'click .event_publish': function (event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("publishLanding", template.data.landing._id, processErrorLoc(259));
  },
  'click .event_unpublish': function (event, template) {
    stopEvent(event, template, this);
    var landing = template.data.landing;
    new Confirmation({
      message: Locale.translate('landing_unpublish_confirm', {landing_name:  Locale.field(landing, 'name', template.data.app)}),
      title: Locale.translate('landing_unpublish_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('landing_unpublish_confirm_button'),
      success: false // whether the button should be green or red
    }, function (result) {
      if (result) {
        Meteor.callWithLock("unpublishLanding", landing._id, processErrorLoc(260));
      }
    });
  },
  'click .event_deleteLanding': function (event, template) {
    stopEvent(event, template, this);
    var landing = template.data.landing;
    new Confirmation({
      message: Locale.translate('landing_delete_confirm', {landing_name: Locale.field(landing, 'name', template.data.app)}),
      title: Locale.translate('landing_delete_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, function (result) {
      if (result) {
        Router.go("/a/" + template.data.app.urlid);
        Meteor.callWithLock("deleteLanding", landing._id, processErrorLoc(261));
      }
    });
  }
});

Template.landingGraphList.onCreated(function () {
  this.skip = new ReactiveVar(0);
  this.limit = new ReactiveVar(50);
  this.autorun(() => {
    Meteor.subscribeTemplate(this, "graph.list", Template.currentData().app._id, this.skip.get(), this.limit.get());
  });
});

Template.landingGraphList.helpers({
  graphsFromApp(appId, landing) {
    if (landing.graph)
      return Graphs.find({ appId: appId, _id: { $ne: landing.graph } });
    return Graphs.find({ appId: appId });
  },
  hasMoreGraphs(appId) {
    return Graphs.find({ appId: appId }).count() >= Template.instance().limit.get(); //TODO make that better, simplified version here. => pagination?
  },
});

Template.landingGraphList.events({
  "click .event_toggleAddGraphToLanding": function (event, template) {
    stopEvent(event, template, this);
    const parentData = Template.parentData(0);
    if (Template.currentData() && Template.currentData().graph) {
      Meteor.callWithLock("updateSetting", "landing", template.data.landing._id, "graph", null, processErrorLoc(262));
    } else {
      Meteor.callWithLock("updateSetting", "landing", template.data.landing._id, "graph", event.currentTarget.dataset.graphid, processErrorLoc(263));
    }
    parentData.graphPopup.close();
  },
  'click .event_loadMoreGraphs': function (event, template) {
    stopEvent(event, template, this);
    template.limit.inc(50);
  },
  'click .event_createGraph': function (event, template) {
    stopEvent(event, template, this);
    const appUrlId = template.data.app.urlid;
    const parentData = Template.parentData(0);
    const button = template.$(".event_createGraph");
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("createGraph", { appId: Template.currentData().appId, orgId: template.data.app.orgId },
      (error, result) => {
        if (!processError(error,264)) {
          parentData.graphPopup.close();
          Router.go("/a/" + appUrlId + "/graph/" + result + "/edit");
        } else {
          reactivatebutton(button, prevButtonContent);
        }
      }
    );
  }
});
