import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import { onFirstInteraction } from '/imports/tools/client/onFirstInteraction.js';

Meteor.startup(function(){
  // load only on first interaction with mouse or keydown
  onFirstInteraction(function(){ //Meteor.setTimeout(
    if(!window.location.host.startsWith('localhost')){ // don't load in development environment
      window.hj||(function(h,o,t,j,a,r){
         h.hj=h.hj||function(){(h.hj.q=h.hj.q||[]).push(arguments)};
         h._hjSettings={hjid:810762,hjsv:6};
         a=o.getElementsByTagName('head')[0];
         r=o.createElement('script');r.async=1;
         r.src=t+h._hjSettings.hjid+j+h._hjSettings.hjsv;
         a.appendChild(r);
     })(window,document,'https://static.hotjar.com/c/hotjar-','.js?sv=');

      Tracker.autorun(function(){
        if(Accounts.isSignedUp()){
          const user = Meteor.user();
          const tags = [];
          if(user){
            if(user.emails && user.emails[0]){
              if(user.emails[0].address) tags.push('email ' + user.emails[0].address + ((user.emails[0].verified)? ' ' + user.emails[0].verified : ''));
            }
            if(user.profile){
              if(user.profile.name) tags.push('name ' + user.profile.name);
              if(user.profile.lang) tags.push('profile lang ' + user.profile.lang);
              if(user.profile.browserLang && user.profile.browserLang.length > 0) tags.push('browser lang ' + user.profile.browserLang.join(' '));
              if(user.profile.on) tags.push('signedUp ' + user.profile.on);
              if(user.profile.initd) tags.push('initd ' + user.profile.initd);
            }
          }
          if(tags.length > 0){
            hj('tagRecording', tags);
          }
        }
      });
    }
  }); // 30000 //load 30s after document is ready
});
