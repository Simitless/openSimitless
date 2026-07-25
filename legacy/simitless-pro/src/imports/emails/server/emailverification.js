import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { EmailSent } from '/imports/database/collections/emailsent.js';
import { Accounts } from '/imports/security/accounts/server/enhancedAccounts.js';

// (server-side)
Meteor.startup(function() {
  Accounts.emailTemplates.from = Locale.translate('emails_sender_security');
  Accounts.emailTemplates.siteName = 'Simitless';
  Accounts.emailTemplates.headers = {
    "X-SMTPAPI": JSON.stringify({
      category: ["security", "sys"],
      filters: {
        "bypass_list_management" : {
          "settings" : {
            "enable" : 1
          }
        },
        templates: {
          settings: {
            enable: 1,
            template_id: "71850846-b4e7-41fd-8cf6-01c050833aed", // general template without text (just small footer), can be used for all languages for now
          }
        },
        // "ganalytics" : {
        //   "settings" : {
        //     "enable" : 1,
        //     "utm_source" : "Transactional Email",
        //     "utm_medium" : "email",
        //     "utm_content" : "Security Messages" // "utm_campaign" : "Security Messages"
        //   }
        // }
      },
      "unique_args": {
        "email_category": "sys"
      }
    })
  };

  //TOOD add proper image in body

  ["verifyEmail", "resetPassword", "enrollAccount"].forEach((emailId) => {
    Accounts.emailTemplates[emailId].subject = function(user) {
      return Locale.translateForUser (user, 'emails_'+emailId+'_title'); //TODO fix accents in email here
    };

    Accounts.emailTemplates[emailId].text = function(user, url) {
      console.log("SECURITY EMAIL TEXT", JSON.stringify(user), url.replace('#/', Locale.userLocaleOrDefault(user)+'/#/'), Locale.userLocaleOrDefault(user));
      return Locale.translateForUser (user, 'emails_'+emailId+'_text', {url: url.replace('#/', Locale.userLocaleOrDefault(user)+'/#/')}); //TODO fix accents in email here
    };

    Accounts.emailTemplates[emailId].html = function(user, url){
      const localizedUrl = url.replace('#/', Locale.userLocaleOrDefault(user)+'/#/');
      console.log("SECURITY EMAIL HTML", JSON.stringify(user), localizedUrl, Locale.userLocaleOrDefault(user));
      EmailSent.insert({
        template: emailId,
        from: Accounts.emailTemplates.from,
        to: Accounts.emailTemplates.to,
        userId: user._id,
        confirmUrl: localizedUrl,
        on: (new Date()).toISOString(),
      });
      return Locale.translateForUser (user,'emails_'+emailId+'_html', {url: localizedUrl}); //TODO fix accents in email here
    }
  });
});
