// import { Locale } from '/imports/locales/';
import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';

Meteor.startup(function(){
  Meteor.setTimeout(function(){
    SimLog.timeout(29);
    const user = Meteor.user();
    if(user){
      const userPrevLangs = user && user.profile && user.profile.browserLang || [];
      if(! window.navigator.languages.every(function(elt,index,array){ return !!~userPrevLangs.indexOf(elt);})){
        Meteor.callWithLock("addSettingServerOnly", "user", Meteor.userId(), "profile.browserLang", window.navigator.languages, true, processErrorLoc(406));
        SimLog.checkpoint("add languages supported in browser record", window.navigator.languages, userPrevLangs);
      }

      if(user && (!(user.profile) || !(user.profile.browserLang) || !~user.profile.browserLang.indexOf(window.navigator.language))){
        Meteor.callWithLock("addSettingServerOnly", "user", Meteor.userId(), "profile.browserLang", window.navigator.language, true, processErrorLoc(407));
        SimLog.checkpoint("add language supported in browser record", window.navigator.language, userPrevLangs);
      }
    }
  }, 2500); // wait 2.5 sec before recording languages so as not to slow things downs

  // done during login
  // Meteor.setTimeout(function(){
  //   SimLog.timeout(30);
  //   const user = Meteor.user();
  //   if(user && Accounts.isSignedUp() && (!(user.profile) || !(user.profile.lang))){
  //     Meteor.callWithLock("updateSetting", "user", Meteor.userId(), "profile.lang", Locale.getLanguage(), true, processErrorLoc(398));
  //     SimLog.debug(("add default user language", Locale.getLanguage());
  //     //TODO detect if it may have a better language and suggest
  //     // ((window.navigator.languages && window.navigator.languages[0]) || window.navigator.language)
  //   }
  // }, 120000); // wait 2 mins before recording default language


});
