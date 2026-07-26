import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { Mailer } from '/imports/emails/server/mailer.js';

var errorEmailContent = function(headers){
  // no user on server side means no language identified, use browser?
  const langs = headers['accept-language'].split(',');
  return Locale.translate("subscribe_404", {}, langs && langs[0] || Locale.defaultLanguage);
};

function processSubscribingRoutes(subUnsub, params, req, res, next) {
  console.log("subscribe", params.userId, "from", params.emailKey, "using key", params.emailKey);
  const emailType  = params.emailType;
  const user = Meteor.users.findOne( { _id: params.userId, emailKey:  params.emailKey }, {fields: {"profile": 1}});
  if(user  && ["info","help","notif"].indexOf(emailType) != -1) {
    try{
      const lang = (user && user.profile && user.profile.lang) || (langs && langs[0]) || Locale.defaultLanguage;
      Meteor.users.update( { _id: user._id }, { $set: {["profile.pref.email."+emailType]: subUnsub} });
      const explType = Locale.translate('subscribe_type_'+emailType, {}, lang);

      Mailer.adminSendMail('confirmation', {
        to: user.profile.name+((user && user.emails && user.emails[0] && user.emails[0].address)?' <'+user.emails[0].address+'>':''),           // 'To: ' address. Required.
        subject: Locale.translate('subscribe_preference_change_confirm_subject', {}, lang),                     // Required.
        replyTo: Locale.translate('emails_sender_security', {}, lang),      // Override global 'ReplyTo: ' option.
        from: Locale.translate('emails_sender_security', {}, lang),         // Override global 'From: ' option.
        userId: user._id,
        text_confirmation: Locale.translate('subscribe_confirm_email_body_'+(subUnsub?'sub':'unsub'),{username: user.profile.name, emailtype: explType, userId: userId, emailKey: params.emailKey}, lang)
      });

      res.statusCode = 200; res.end(Locale.translate('subscribe_confirm_page_'+(subUnsub?'sub':'unsub'),{emailtype: explType}, lang));
      }catch(error){
        res.statusCode = 500; res.end(errorEmailContent(req.headers));
      }
  } else {
    res.statusCode = 404; res.end(errorEmailContent(req.headers));
  }
}

Router.server.route("/subscribe/:userId/type/:emailType/key/:emailKey", function(params, req, res, next){
  processSubscribingRoutes(true, params, req, res, next);
});

Router.server.route("/unsubscribe/:userId/type/:emailType/key/:emailKey", function(params, req, res, next) {
  processSubscribingRoutes(false, params, req, res, next);
});


function unavailSubscribeRoute(params, req, res, next) {
  console.log("unsubscribe", params.userId, "from", params.emailKey, "using key", params.emailKey);
  res.statusCode = 404; res.end(errorEmailContent(req.headers));
}

[
  "/subscribe/:userId/type/:emailType/key/",
  "/subscribe/:userId/type/:emailType/",
  "/subscribe/:userId/type/",
  "/subscribe/:userId/",
  "/subscribe/",
  "/unsubscribe/:userId/type/:emailType/key/",
  "/unsubscribe/:userId/type/:emailType/",
  "/unsubscribe/:userId/type/",
  "/unsubscribe/:userId/",
  "/unsubscribe/",
].forEach(function registerUnavailable(route){
  Router.server.route(route, unavailSubscribeRoute);
});
