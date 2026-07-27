// import { Locale } from '/imports/locales/';
import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';

Meteor.startup(function(){
  Meteor.setTimeout(function(){
    Tracker.autorun(function () { //computation.stop();
      const user = Meteor.user();
      if(user){
        if(user && user.markDel){
          console.log("USER WAS MARKED FOR DELETION, REMOVE MARK, KEEP ACCOUNT");
          Meteor.call("resetMarkDel", processErrorLoc(497));
        }
      }
    });
  }, 4000);
});
