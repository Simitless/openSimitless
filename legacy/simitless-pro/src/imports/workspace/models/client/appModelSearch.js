import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Session } from 'meteor/session';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { buildSearchRegexp, highlightSearch } from '/imports/tools/client/highlightSearch.js';
import { createOrReturnAppAsync } from '/imports/workspace/models/client/createOrReturnAppAsync.js';
import { loadChat, isChatLoaded } from '/imports/tools/client/loadchat.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { Quotas } from '/imports/tools/quotas/';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import SearchSource from '/imports/tools/searchsource/client/';
import rwindow from '/imports/tools/client/rwindow.js';
import delay from '/imports/tools/delay.js';
import './appModelSearch.html';
import './appModelSearch.css';
import '/imports/style/imageEffects.css';
import '/imports/style/tiled-wall.css';
import './appModelTile.js';
import './modelSearchWizard.js';

//console.log("LOAD appModelSearch.js");

const AppModelSearch = new SearchSource('appModels', ['name', 'desc', 'tags'], {
  keepHistory: 1000 * 60 * 5,
  // localSearch: true
});

// global settings for search
// Session.set('appModelSearchString', ''); // DO NOT RESET TO MAINTAIN MEMORY ON HOT RELOAD

Template.appModelSearch.onCreated(function(){
  const template = this;

  template.categories = new ReactiveVar([]); // get categories for displaying app models
  template.selectedCategories = new ReactiveVar([]); // manage categories to hide

  // handle legacy model preview urls
  if(Router.getQueryParam("preview")){
    Router.redirect('/a/'+Router.getQueryParam("preview"));
  }else{
    // search for models
    template.numResults = new ReactiveVar(6);
    template.skip = new ReactiveVar(0);
    template.loadingSearch = new ReactiveVar(false);
    template.loadingTags = new ReactiveVar(true);

    template.autorun(()=>{ // when search params change
      const searchTextChanged = Session.get('appModelSearchString');
      const categoriesChanged = template.selectedCategories.get();
      template.skip.set(0);
    });

    template.autorun(()=>{
      template.loadingSearch.set(true);
      AppModelSearch.search(Session.get("appModelSearchString") || "",{
        limit: template.numResults.get(),
        skip: template.skip.get()*template.numResults.get(),
        lang: Locale.currentUserLocaleOrDefault(),
        categories: template.selectedCategories.get()
      });
    });

    template.autorun(()=>{
      processError(AppModelSearch.getStatus().error,27);
    });

    template.autorun(() => {
      Meteor.call("getModelsTags", Locale.currentUserLocaleOrDefault(), (error, tags)=>{
       if(!processError(error) && tags){
         template.categories.set(tags);
         // load url-defined categories
         // console.log("getModelsTags", tags, Router.getQueryParam('categories'));
         // if(Router.getQueryParam('categories')){
         //   selectedCategories.set(Router.getQueryParam('categories').split(','));
         //   Router.setQueryParam({categories: 'null'});
         // }else if(template.selectedCategories.get().length <= 0) template.selectedCategories.set(tags);
       }
       template.loadingTags.set(false);
      });
    });


    template.autorun(()=>{ // manage display of category listed
      template.hideLabels = new ReactiveVar(rwindow.screen('lte', 'small'));
    });

    template.autorun(()=>{ // manage display of category listed
      const screenSize = rwindow.innerWidth()
      if(screenSize < 768)      { template.skip.set(Math.floor(template.skip.curValue * template.numResults.curValue / 5) ); template.numResults.set(5); }
      else if(screenSize < 992) { template.skip.set(Math.floor(template.skip.curValue * template.numResults.curValue / 4) ); template.numResults.set(4);  }
      else if(screenSize < 1400){ template.skip.set(Math.floor(template.skip.curValue * template.numResults.curValue / 6) ); template.numResults.set(6); }
      else if(screenSize < 2000){ template.skip.set(Math.floor(template.skip.curValue * template.numResults.curValue / 8) ); template.numResults.set(8); }
      else if(screenSize < 2500){ template.skip.set(Math.floor(template.skip.curValue * template.numResults.curValue / 10)); template.numResults.set(10); }
      else if(screenSize < 5000){ template.skip.set(Math.floor(template.skip.curValue * template.numResults.curValue / 15)); template.numResults.set(15); }
      else                      { template.skip.set(Math.floor(template.skip.curValue * template.numResults.curValue / 50)); template.numResults.set(50); }
    });
  }
});

Template.appModelSearch.helpers({
  // suggestedModelAppsCategory: function(category, suggestedApps){
  //   const langs = _.unique([Locale.currentUserLocaleOrDefault(), Locale.currentUserLocaleOrDefault().split("-")[0]]);
  //   return _.filter(suggestedApps,  function(app){ // check if the app has the provided category listed in tags of the active language and its root
  //     return app && app.i18n && app.i18n[langs[0]] && app.i18n[langs[0]].tags && !!~app.i18n[langs[0]].tags.indexOf(category)
  //       || langs.length > 0 && app && app.i18n && app.i18n[langs[1]] && app.i18n[langs[1]].tags && !!~app.i18n[langs[1]].tags.indexOf(category);
  //   });
  // },
  getSuggestedModelApps: function(){
    const searchString = Session.get('appModelSearchString') || "";
    const regexp = buildSearchRegexp(searchString);

    const models = AppModelSearch.getData({
      docTransform: function(doc){
        return _.extend({}, doc, {
          i18n: _.object(_.keys(doc.i18n).map((lang)=>{
            return [
              lang, {
                tags: highlightSearch(doc.i18n[lang].tags, regexp),
                name: highlightSearch(doc.i18n[lang].name, regexp),
                desc: highlightSearch(doc.i18n[lang].desc, regexp)
              }
            ]
          })),
        });
      },
      sort: {score: -1, modelUse: -1}, //(_.isEmpty(searchString))?[["modelUse", -1]]:
    });

    const instance = Template.instance();
    instance && instance.loadingSearch && instance.loadingSearch.set(false);
    // console.log("get Suggested Models", models);
    return models;
  },
  // filterCategories: function(suggestedApps){
  //   const instance = Template.instance();
  //   const selectedCategories = instance.selectedCategories.get;
  //   const skip = instance.skip.get() * instance.numResults.get();
  //   const numResults = instance.numResults.get();
  //
  //   const models = [];
  //   for (let i = skip; i < suggestedApps.length; i++) {
  //     const model = suggestedApps[i];
  //     const diff = _.union(Locale.field(model,"tags",model), selectedCategories);
  //     if(diff && diff.length > 0){
  //       models.push(model);
  //     }
  //   }
  //   return models;
  // },
  searchStatus: function() {
    return AppModelSearch.getStatus();
  },
  searchMetadata(){
    return AppModelSearch.getMetadata();
  },
  hasNextResults(count){
    const instance = Template.instance();
    return instance && instance.skip && instance.numResults && ((instance.skip.get()+1)*instance.numResults.get()) < count;
  },
  hasPreviousResults(){
    const instance = Template.instance();
    return instance && instance.skip && instance.skip.get() > 0;
  },
  getWorkspace: function(){
    const urlid = Router.getParam('wsUrlId');
    if(urlid){
      return Workspaces.findFromUrlId(urlid, {fields: {_id: 1, urlid:1}});
    }
  },
  isChatLoaded: function(){
    return isChatLoaded.get();
  },
});

Template.appModelSearch.events({
  'click .event_loadChat': function(event, template){
    stopEvent(event, template, this);
    if(!isChatLoaded.get() || !Tawk_API){
      template.$('.event_loadChat').html('<i class="fas fa-spinner fa-pulse fa-lg"></i>')
      loadChat({toggleOpen: true});
    }else Tawk_API.toggle();
  },
  'click .event_previousResults': function(event, template){
    stopEvent(event, template, this);
    template.skip.dec(1);
    Router.scrollToTop();
  },
  'click .event_nextResults': function(event, template){
    stopEvent(event, template, this);
    template.skip.inc(1);
    Router.scrollToTop();
  },
  'blur/change/input .event_searchAppModel': _.debounce(function (event, template){
    Session.set('appModelSearchString', parseOutHTML(event.target.value));
  }, 100),

  'click .event_exclusiveCategory': function(event, template){
    stopEvent(event, template, this);
    template.selectedCategories.set([""+this]); // need "" as this returns an object String rather than a primitive string and it makes problems when comparing values
  },
  'click .event_toggleCategory': function(event, template){
    stopEvent(event, template, this);
    template.selectedCategories.toggleInArray(""+this); // need "" as this returns an object String rather than a primitive string and it makes problems when comparing values
  },
  'click .event_toggleAllCategories': function(event, template){
    stopEvent(event, template, this);
    const categories = template.categories.get();
    if(template.selectedCategories.length() >= categories.length){
      template.selectedCategories.set([]);
    }else{
      template.selectedCategories.set(categories);
    };
  },
  'click .event_hideAllCategoriesLabels': function(event, template){
    stopEvent(event, template, this);
    template.hideLabels.toggle();
  },
  'click .event_clearSearch': function(event, template){
    stopEvent(event, template, this);
    Session.set('appModelSearchString', '');
  }
});

// Template.appModelSearch.onRendered(function(){
//   // if there was a search string in the previous version before code reload, apply it
//   if(Session.get('appModelSearchString')){
//     console.log("Restore search from session", Session.get('appModelSearchString'));
//     this.$('input.target_prefillSearch').val(Session.get('appModelSearchString') || "")
//   }
// });



Template.appModelNewApp.events({
  'click .event_proceedToApp': async function(event, template){
    stopEvent(event, template, this);
    if(template.data.app){
      Router.go(`/a/${template.data.app.urlid}/?edit=type`);
    }else{
      const urlid = Router.getParam('wsUrlId');
      const workspace = urlid ? Workspaces.findFromUrlId(urlid, {fields: {_id: 1, urlid:1}}): null;
      const app = await createOrReturnAppAsync(workspace, template.data.app, parseOutHTML(Session.get('appModelSearchString')) || null);
      if(app) Router.go(`/a/${app.urlid}/?edit=type`);
    }
  },
});

Template.appModelNewAppImport.events({
  'click .event_proceedToApp': async function(event, template){
    stopEvent(event, template, this);
    if(template.data.app){
      Router.go(`/a/${template.data.app.urlid}/import`);
    }else{
      const urlid = Router.getParam('wsUrlId');
      const workspace = urlid ? Workspaces.findFromUrlId(urlid, {fields: {_id: 1, urlid:1}}): null;
      const app = await createOrReturnAppAsync(workspace, template.data.app, parseOutHTML(Session.get('appModelSearchString')) || null);
      if(app) Router.go(`/a/${app.urlid}/import`);
    }
  },
});

Template.appModelNewAppFromExport.events({
  'click .event_proceedToApp': async function(event, template){
    stopEvent(event, template, this);
		const button = template.$(".event_proceedToApp");
    if(template.data.app){
      Router.go(`/a/${template.data.app.urlid}/?edit=type`);
    }else{
      const urlid = Router.getParam('wsUrlId');
      const workspace = urlid ? Workspaces.findFromUrlId(urlid, {fields: {_id: 1, urlid:1}}): null;
        const app = await createOrReturnAppAsync(workspace, template.data.app, parseOutHTML(Session.get('appModelSearchString')) || null);
      if(app){
        Router.go(`/a/${app.urlid}/?edit=type`);
        const { loadAppDataForImport } = await import('/imports/app/client/edition/tools/appImporter.js');
        await delay(500);
        loadAppDataForImport(app, button);
      }
    }


  },
});
