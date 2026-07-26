import { Locale } from '/imports/locales/';
import '/imports/security/client/checklogged.js';
import '/imports/workspace/client/workspaces.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './keepactive.html';

//console.log("LOAD keepactive.js");

Template.keepactive.onCreated(function(){
  this.autorun(function () { //computation.stop();
    const user = Meteor.user();
    if(user){
      if(user && user.markDel){
        console.log("USER WAS MARKED FOR DELETION, REMOVE MARK, KEEP ACCOUNT IMMEDITELY");
        Meteor.call("resetMarkDel", processErrorLoc(497));
      }
    }
  });
});
