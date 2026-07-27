import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '../methods.js';

////////////////////////////////////// ACCOUNTS ANONYMOUS AUTO LOGIN //////////////////////////////////////

Meteor.startup(function(){
  // autoLoginEnabled
  Tracker.autorun(function () {
    if (!Meteor.userId()) {
      console.log("** USER ANONYMOUS LOGIN");
      Accounts.callLoginMethod({
        methodArguments: [{ anonymous: true }],
        validateResult: (result) => {
          console.log('success ANONYMOUS LOGIN', result);
        },
        userCallback: (error, result)=>{
          console.log("** USER LOGGED ANONYMOUSLY");
          if(error){
            if(error.reason != "Unrecognized options for login request"){ // ignore that error, it appears when a guest verifies its email link while already logged...
              processError(error, 474)
            }else console.log("Ignored error, auto-logging new user during verification.", error);
          }
        }
      });
    }
  });
});
