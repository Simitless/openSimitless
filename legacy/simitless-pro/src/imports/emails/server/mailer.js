import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { EmailSent } from '/imports/database/collections/emailsent.js';
import throwError from '/imports/tools/throwError.js';

export const Mailer = { // import { Mailer } from '/imports/emails/server/mailer.js';
  templatesList: [
    // { name: "confirmation",                            type: "sys",   sender:'system',     params: ["text_confirmation"]},// need to list all confirmations and implement the events
    { name: "apprecationEmailNewPayingCustomer",       type: "sys",   sender:'marketing',  params: []}, //done
    // { name: "firstSubscriber",                         type: "sys",   sender:'marketing',  params: ["product_name","product_url","app_url"]}, // event not set yet
    { name: "invitationToJoin",                        type: "sys",   sender:'marketing',  params: ["sender_name", "workspace_app_name", "invitation_link","invitation_email" ]}, //done
    { name: "notificationEmail",                       type: "notif", sender:'system',     params: ["notification_text"]},//done
    // { name: "productOwnerClosingDownProduct",          type: "sys",   sender:'marketing',  params: ["product_name","product_subscribers_list_url","workspace_pricing_url","app_products_url"]}, //event not set
    // { name: "productOwnerRemovedSubscriberNow",        type: "sys",   sender:'marketing',  params: ["subscriber_name", "app_name", "product_name", "product_subscribers_list_url"]}, //event not set
    // { name: "productOwnerRemovedSubscriberEnd",        type: "sys",   sender:'marketing',  params: ["subscriber_name", "app_name", "product_name", "product_subscribers_list_url"]}, //event not set
    // { name: "productSubscriptionCancelNowByProdOwner", type: "sys",   sender:'marketing',  params: ["product_name"]}, //event not set
    // { name: "productSubscriptionCancelEndByProdOwner", type: "sys",   sender:'marketing',  params: ["product_name", "product_url"]}, //event not set
    // { name: "productUp",                               type: "sys",   sender:'marketing',  params: ["product_name", "product_url", "app_name", "app_url"]}, //event not set yet
    { name: "quotasExceedData",                        type: "sys",   sender:'marketing',  params: ["workspace_url","workspace_name"]},//done
    { name: "quotasExceedUsers",                       type: "sys",   sender:'marketing',  params: ["workspace_url","workspace_name"]},//done
    { name: "quotasExceedFiles",                       type: "sys",   sender:'marketing',  params: ["workspace_url","workspace_name"]},//event not set yet
    { name: "accountMarked",                           type: "sys",   sender:'system',     params: []},
    // { name: "welcome",                                 type: "sys",   sender:'marketing',  params: []},//done // consolidated in showing ropes
    // { name: "showingTheRopes",                         type: "help",  sender:'marketing',  params: []}, //done
    // { name: "accountCancellation",                     type: "sys",   sender:'marketing',  params: []},//event not set yet
    { name: "subscribedToProduct",                     type: "sys",   sender:'marketing',  params: ["product_name", "product_url", "app_name", "app_url", "subscription_amount","plan_interval"]}, //done
    // { name: "suggestionToUpgrade",                     type: "help",  sender:'marketing',  params: ["workspace_name","workspace_url","workspace_plan_url"]},//event not set yet
    { name: "termsAndConditionUpdate",                 type: "sys",   sender:'legal',      params: []}, // manual
    // { name: "emailVerification",                        type: "sys",    id: "bed9a47b-2cbb-4cbb-9f3e-9389d8db573d",  params: ["email_confirmation_url"]},//done
  ],
  adminSendMail: function(templateName, params){
    const emailTemplate = _.findWhere(Mailer.templatesList, {name: templateName});
    check(emailTemplate, Object);
    let emailAllowed = true;
    let emailTo = null;
    let emailLang = null;
    let user = null;
    if(params.userId){
      user = Meteor.users.findOne( { $or: [{_id: params.userId}, {username: params.userId}]}, {fields: {emails: 1, "profile": 1, emailKey: 1}});
      if(user){
        if(user.emails && user.emails[0] && user.emails[0].address) {
          if(user.profile && user.profile.name){
            emailTo = user.profile.name +" <"+user.emails[0].address+">";
          }else {
            emailTo = user.emails[0].address;
          }
        }

        if(user.profile && user.profile.pref && user.profile.pref.email && emailTemplate && emailTemplate.type != 'sys'){
          emailAllowed = user.profile.pref.email[emailTemplate.type];
        }
      }
      if(user.profile.lang){
        emailLang = user.profile.lang;
      }
    }

    if(!emailTo && params.emailTo){
      emailTo = params.emailTo;
      if(params.subscriberName){
        emailTo = params.subscriberName +" <"+emailTo+">";
      }
    }

    if(emailAllowed && emailTo){
      check(emailTo, String);

      if(!emailLang){
        if(!user) user = {};
        if(!user.profile) user.profile = {};
        if(!user.profile.lang) user.profile.lang = emailLang || params.lang;
      }

      console.log("SEND EMAIL", emailTo, "with", templateName, " - args ", JSON.stringify(arguments));

      // check all params are here
      if(emailTemplate.params.length > 0){
        for (let i = 0; i < emailTemplate.params.length; i++) {
          if(! (emailTemplate.params[i] in params)){
            throwError(5030, {paramName: emailTemplate.params[i]});
          }
        }
      }

      const emailFilters = {
        "category": ["mailer", emailTemplate.type, emailTemplate.name],
        "filters": {
          "templates": {
            "settings": {
              "enable": 1,
              "template_id": "71850846-b4e7-41fd-8cf6-01c050833aed", // general template without text (just small footer), can be used for all languages for now
            }
          },
          "ganalytics" : {
            "settings" : {
              "enable" : 1,
              "utm_source" : "Transactional Email",
              "utm_medium" : "email",
              "utm_content" : "Security Messages",
            }
          }
        },
        "unique_args": {
          "email_category": emailTemplate.type
        }
      };

      if(emailTemplate.name == "notificationEmail"){
        emailFilters.filters.spamcheck = {
          "settings" : {
            "enable" : 1,
            "maxscore" : 6.0,
            // "url" : "http://example.com/compliance"
          }
        }

        // replace indirect notification urls to route to the platform when in email form
        s.replaceAll(params.notification_text,'href="/', 'href="https://simitless.com/');
        s.replaceAll(params.notification_text,'href=\'/', 'href=\'https://simitless.com/');
      }

      // set to and from
      const emailSettings = {
        from: Locale.translateForUser(user, 'emails_sender_'+emailTemplate.sender), //TODO fix accents in email here
        to: emailTo,
        headers: {
          // "Content-Type" : "text/html",
          "X-SMTPAPI": JSON.stringify(emailFilters),
        },
      };

      const body = Locale.translateForUser(user, 'emails_template_'+emailTemplate.name+'_body', params || {});
      emailSettings.subject = Locale.translateForUser(user, 'emails_template_'+emailTemplate.name+'_subject', params);
      emailSettings.html = "<h1 style=\"text-align: center;\">" + emailSettings.subject + "</h1>"
        + body
        // set footer details
        + "<br><br><p style=\"font-size: smaller; text-align: right;\"><small>"
        + ((user && user._id)? `<a href=\"https://simitless.com/unsubscribe/${user._id}/type/${emailTemplate.type}/key/${user.emailKey}\">${Locale.translateForUser (user, 'emails_link_unsubscribe')}</a> | `:"")
        + "<a href=\"https://simitless.com/user/preference\">" + Locale.translateForUser(user, 'emails_link_preferences') + "</a>"
        + "</small></p>";
      emailSettings.text = parseOutHTML(body);


      if(params.replyTo) emailSettings.replyTo = params.replyTo;
      if(params.from) emailSettings.replyTo = params.from;

      // send email
      if(!Meteor.isDevelopment || Meteor.settings.testDevMails){
        console.log("SEND EMAIL READY", JSON.stringify({from: emailSettings.from, to: emailSettings.to, subject: emailSettings.subject}));
        Email.send(emailSettings);
      }

      //save email sent
      emailSettings.data = params;
      emailSettings.on = (new Date()).toISOString();
      EmailSent.insert(emailSettings);

      return emailTo;
    }else return "NO ONE as the recipient is unsubscribed from emails of type '"+emailTemplate.type+"'.";
  },
  adminSendBulk: function(templateName, params){
    console.log("SEND EMAIL BULK", templateName, JSON.stringify(params));

    const emailTemplate = _.findWhere(Mailer.templatesList, {name: templateName});
    check(emailTemplate, Object);
    if(params.userId == "ALL"){
      Meteor.users.find( {}, {fields: {emails: 1,  "profile.pref.email": 1} }).forEach(function(u){
        if(u && u.profile&& u.profile.pref && u.profile.pref.email && u.profile.pref.email[emailTemplate.type] && u.emails && u.emails[0]) {
          params.emailTo = u.emails[0].address;
          Mailer.adminSendMail(templateName, params);
        }
      });
      return "ALL users";
    }
    return "NO ONE, because the call to bulk send seems odd."
  }
};




Meteor.methods({
  // using this, somebody with mailing rights can send a template to every user on the platform
  adminSendMail:function(templateName, params){
    SimLog.path({templateName, params});
    check(templateName, String);
    check(params, Object);
    SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-mailing');
    if("ALL" == params.userId)
      return Mailer.adminSendBulk(templateName, params);
    else
      return Mailer.adminSendMail(templateName, params);
  },
  // this methods is used to trigger selected emails template to the currently logged user
  // triggerEmail: function(templateName){
  // SimLog.path({templateName});
  //   check(templateName, String);
  //   SystemRoles.checkLogged();
  //   const selfSendAllow = ["welcome","showingTheRopes"];
  //   if(_.contains(selfSendAllow, templateName))
  //     return Mailer.adminSendMail(templateName, {userId: Meteor.userId()});
  // },
  getEmailTemplates: function () {
    SimLog.path();
    return Mailer.templatesList;
  }
});
