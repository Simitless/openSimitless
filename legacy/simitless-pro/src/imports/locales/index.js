import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { Session } from 'meteor/session'
// import { Applications } from '/imports/database/collections/applications .js'; //not imported here. It will be available globally when appUrlId is available in the router
import Polyglot from 'node-polyglot';
import importLanguage from './languageFilesRegistry.js';

//console.log("LOAD locales/index.js");

const navigatorLanguage = ((Meteor.isClient) && window.navigator.languages[0].split('-')[0]) || 'en';
const availableLanguages = ['en', 'en-GB', 'en-EU', 'fr'];
const acceptLanguages = {
  'en-AU': 'en',
  'en-IN': 'en',
  'en-IE': 'en-EU',
  'en-US': 'en',
  'fr-FR': 'fr',
  'fr-BE': 'fr',
  'fr-QC': 'fr',
  'de': 'en-EU',
  'it': 'en-EU',
  'es': 'en-EU',
  'es_419': 'en', // latin america and caribbean identifier
  'es-MX': 'en',
  'es-GT': 'en',
  'pt': 'en-EU',
  'pt-BR': 'en'
};

// = global.Locale ||
export const Locale = { // import { Locale } from '/imports/locales/';
  defaultLanguage: (!!~availableLanguages.indexOf(navigatorLanguage) && navigatorLanguage) || 'en',
  availableLanguages,
  navigatorLanguage,
  acceptLanguages,
  availableLanguagesWithin: function(restrictSelection){
    if(restrictSelection && restrictSelection.length > 0)
      return _.intersection(Locale.availableLanguages, restrictSelection);
    else
      return Locale.availableLanguages;
  },

  _langStore: {},
  _keysLoaded: [], // exact modules that have been loaded, with the language that they have been loaded (prevents caching again)
  _langSources: ['main'], // modules keys that have been loaded

  userLocale: function(user){
    if(user && user.profile && user.profile.lang){
      return user.profile.lang;
    }
    return null;
  },
  currentUserLocale: function(){
    if(Meteor.isClient){
      const locale = Locale.getLanguage();
      if(locale){
        return locale;
      }
    }
    try{
      return Locale.userLocale(Meteor.user());
    }catch(error){
      // this happens in cases the call originates from the server and not in a method
      // (for example, in defer or other callbacks)
      return null;
    }
    return null;
  },
  userLocaleOrDefault: function(user){
    return Locale.userLocale(user) || Locale.defaultLanguage;
  },
  currentUserLocaleOrDefault: function(){
    return Locale.currentUserLocale() || Locale.defaultLanguage;
  },

  languageFlag: function(code){
    return Locale.translate('language_flag_'+ (code || Locale.getLanguage()));
  },
  languageName: function(code){
    return Locale.translate('language_'+ (code || Locale.getLanguage()));
  },
  currentEditLanguage: function(app){
    // const appUrlId = Router.getParam("appUrlId");
    // app = app || (appUrlId && Applications.findFromUrlId(appUrlId, {fields: {_id: 1}}));
    if(app){
      return Session.get("editLang"+app._id) || app.lang;
    }
    return Locale.getLanguage();
  },

  addSource: async function(sourceKey){
    const routerLang = Router.getParam("locale");
    // priority to the language in the url as the language may be currently switching (for example, when performing an initial reload)
    const lang = (routerLang && !!~(Locale.availableLanguages.indexOf(routerLang)) && routerLang) || Locale.currentUserLocaleOrDefault();
    try{
      const key = sourceKey+'.'+lang;
      if(!~Locale._keysLoaded.indexOf(key)){ // check it's not been loaded yet
        // console.log("ADD LANG SOURCE", sourceKey+'.'+lang);
        const phrases = await importLanguage(key);
        Locale._keysLoaded.push(key); //log that the language has been loaded
        if(phrases){
          // the module exists, store it in sources (mostly used in case language changes)
          Locale._langSources.push(sourceKey);
          Locale._langSources = _.unique(Locale._langSources);

          // if the store does not exist yet, create it
          if(!Locale._langStore[lang]){ Locale._langStore[lang] = new Polyglot(lang); }

          // import sentences into the polyglot lib to use them
          Locale._langStore[lang].extend(phrases);
          if(Meteor.isClient && Locale._newSourceAdded){
            Locale._newSourceAdded.toggle();
          }
        }else{
          console.warn("No phrases in language file: ", sourceKey);
        }
      }
    }catch(error){
      console.error(error);
    }
  },

  translate: function(key, options, lang){ // i18n with current user lang or default
    const refresh = Meteor.isClient && Locale._newSourceAdded && Locale._newSourceAdded.get();
    const currLang = Meteor.isClient && Locale.currLang && Locale.currLang.get(); // make this reactive when language is finally loaded
    // if(key == 'seo_description' || key == 'loading_sentences_random_waiting_message') console.log("GET TRANSLATION", {key, options, lang});
    // fix Spacebars arg that are different when using this function as a Blaze helper
    // console.log("IS SPACEBARS LOADED ?", global.Spacebars, options);
    if(global.Spacebars && options instanceof Spacebars.kw && options.hash){
      options = options.hash || null;
    }else if(global.Spacebars && lang instanceof Spacebars.kw) lang = null;

    // collects missing keys
    if(key && _.isString(key) && key.trim().length > 0){
      const translation = Locale._langStore[(lang || Locale.currentUserLocaleOrDefault())].t(key, options || {}); // args && args.length && args.length > 0 && args[arguments.length-1] && args[args.length-1].hash ||

      //log missing translations
      if(translation == key && !translation){
        const error = {
          reason: "Translation missing",
          details: "'"+key+"' was not translated in the multilingual files.",
        };
        Meteor.call("logError", error, {
          url: (window)? window.location.href: "",
          routeName: (Router)? Router.getRouteName(): "Server Side",
          error: error,
          logHistory: Meteor.isClient && JSON.stringify(console.logHistory) || undefined
        });
        return "...";
      }

      return translation;
    }else{
      if(Meteor.isDevelopment) console.warn("Empty language key", key);
      return "";
    }
  },
  translateForUser: function(user, key, options){
    if(user && user.profile && user.profile.lang){
      return Locale.translate(key, options || {}, user.profile.lang);
    }else{
      return Locale.translate(key, options || {}, Locale.defaultLanguage);
    }
  },
  field: function(object, field, app=null, lang=null){
    // quick exit in case of empty object or object without the necessary data
    if(!object || !(object.i18n || object[field])) {
      // console.log("LOCALE FIELD", {object, field, app, lang}, "null 1");
      return null;
    }

    // TODO memoize pre-processing?
    // let's bring in more app information
    const defApp = (app && _.isObject(app) && app.lang && app) || object.lang && object || null;
    //object.appId && !!Applications && Applications.findOne(object.appId, {fields: {lang: 1, langs: 1}})

    // cannot force having an app as when getting data from types used as models, there are no data on the app available
    // if(!defApp){
    //   // console.log("LOCALE FIELD", {object, field, app, lang}, "null 2");
    //   return null;
    // }

    // parse language to have the target and the possibly parent language
    const selectLang = (_.isString(lang) && lang) || Locale.currentUserLocale() || defApp && defApp.lang  || Locale.defaultLanguage;
    // console.log("selectLang",selectLang);
    const subLang = selectLang.split("-")[0];

    // list of languages by priority preferred language, parent of preferred, siblings of preferred, then remaining app default language
    const appLangs = _.compact(_.flatten([defApp && defApp.lang, defApp && defApp.langs && defApp.langs.forEach((l)=>{ return l.startsWith(subLang);}), defApp && defApp.langs]));
    const langs = _.compact(_.unique(_.flatten([_.intersection([selectLang, subLang], appLangs), appLangs])));

    // in case no language has been selected (in the case of type models...)
    if(!langs){
      langs.push(...[selectLang, subLang]);
    }

    // find language based on priority
    if(object.i18n){
      for(let l of langs){
        if(object.i18n[l]){ // if language exist
          // console.log("LOCALE FIELD", {object, field, app, lang}, {defApp, selectLang, subLang, langs, appLangs}, object.i18n[l][field]);
          return object.i18n[l][field]; // return value for the language if there is one (but prevent fallback if there is none).
        }
      }
    }

    // then, legacy fallbacks (but it's not legacy if it's not an object, for example when calling to meta-columns descriptions)
    // this assumes that we use Random.id() to generate documents ids and that the ids are 17 char long
    if(object._id && object._id.length == 17) SimLog.legacy({object, field, selectLang, subLang, defApp, langs});
    // try getting the old value from the previous way of storing it in the platform
    let value = object[field];

    if(!value){
      // try getting the indicated or current or user locale, regardless of app availability (may return old data from templates rather than actual value that was expected)
      value = object.i18n && object.i18n[selectLang] && object.i18n[selectLang][field];

      if(!value){
      // try to get value with a parent locale
        if(selectLang && _.isString(selectLang)){
          if(selectLang != subLang){
            value = object.i18n && object.i18n[subLang] && object.i18n[subLang][field];
          }
        }

        // fallback on any of the other language in the system
        if(!value){
          for (let sysLang of Locale.availableLanguages) {
            if(object.i18n && object.i18n[sysLang] && object.i18n[sysLang][field]){
              value = object.i18n[sysLang][field];
              break;
            }
          }

          // value is null for sure
          if(!value) value = null;
        }
      }
    }
    // console.log("LOCALE FIELD", {object, field, app, lang}, value);
    return value;
  }
}


if(!global.Locale){
  global.Locale = Locale;

  async function loadLanguage(lang){
    if(!Locale._langStore[lang]){
      Locale._langStore[lang] = new Polyglot(lang);
    }

    for(let i = 0; i < Locale._langSources.length; i++) {
      const key = Locale._langSources[i]+'.'+lang;
      if(!~Locale._keysLoaded.indexOf(key)){ // check it's not been loaded yet
        Locale._keysLoaded.push(key); //log that the language has been loaded / is loading
        Locale._langStore[lang].extend(await importLanguage(key));
      }
    }
  }

  if(Meteor.isClient){
    Template.registerHelper("Locale", Locale);

    import { Template } from 'meteor/templating';
    import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
    import { Tracker } from 'meteor/tracker';
    import moduleIsAvailable from '/imports/tools/moduleIsAvailable.js';

    Locale.currLang = new ReactiveVar(Router.getParam("locale") || null);
    Locale.getLanguage = function(){ return Locale.currLang.get(); };
    Locale.setLanguage = function(locale){ Router.setParams({locale}); };
    Locale.getBaseLanguage = function(){ return Locale.currLang.get().split('-')[0]; };
    Locale.momentLoaded = new ReactiveVar(false);

    Locale._newSourceAdded = new ReactiveVar(true), // triggers a reactive refresh when a source is added

    // track url language indicator changes and filter them out using a reactiveVar
    // make language change where necessary when the parameter changes
    Tracker.autorun(async ()=>{
      const locale = Router.getParam("locale") || global.location.href.split('/')[3]; // if router not loaded yet, do an educated guess before falling to the default language
      // filter out locale to match available languages to avoid error when language list not loaded yet
      const newLang = (locale && !!~Locale.availableLanguages.indexOf(locale))? locale : Locale.defaultLanguage;

      if(newLang != Locale.currLang.get()){
        // console.log("CHANGE LANGUAGE", newLang);

        // set html lang tag
        document.getElementsByTagName("html")[0].setAttribute('lang', newLang);

        // reload all sources in the new language (the previous language remains cached)
        await loadLanguage(newLang);

        // console.log("SET LANGUAGE", newLang);
        // trigger language change now that it's loaded
        Locale.currLang.set(newLang);

        // set it in moment library to use correct date locale settings if moment exists already
        if(Locale.momentLoaded.get() || moduleIsAvailable('moment')){
          Locale.momentLoaded.currValue = true; // correct the value for the future but without re-triggering the update of this autorun
          const moment = (await import('moment')).default;
          // console.log("ENSURE DATE LANGUAGE LOADED");
          // import moment from 'moment'; // do not import if it is not there already
          if(newLang.startsWith('fr')){
            import('moment/locale/fr').then(()=>{
              moment.locale('fr');
            });
          }else{
            moment.locale('en');
          }
        }
      }
    });

  }

  if(Meteor.isServer){
    for (let i = 0; i < Locale.availableLanguages.length; i++) {
      const lang = Locale.availableLanguages[i];
      Locale._langSources.push(...['licences', 'dash', 'graph', 'import', 'emails', 'workflow', 'workspace'])
      Locale._langSources = _.unique(Locale._langSources);
      // console.log("ALL LANGUAGE SOURCES ADDED ON SERVER", JSON.stringify(Locale._langSources));
      loadLanguage(lang);
    }
  }
}
