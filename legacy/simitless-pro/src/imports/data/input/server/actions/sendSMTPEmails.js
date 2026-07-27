import { Meteor } from 'meteor/meteor';
//import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Applications } from '/imports/database/collections/applications.js';
import Users from '/imports/tools/users.js';
import delay from '/imports/tools/delay.js';

import nodemailer from 'nodemailer';
import { htmlToText } from 'nodemailer-html-to-text';
import inlineBase64 from 'nodemailer-plugin-inline-base64';
import {check, Match} from '/imports/security/extendCheck.js';


// const messageFields = ["to","cc","bcc","subject","text","html","sender","replyTo","inReplyTo","references","attachDataUrls","watchHtml","amp","encoding","raw","textEncoding","priority","headers","messageId","date","list"];
// from, redirect, onebyone, transport -> processed indepentently // TODO add attachments processing
// const recipientsFields = ["to", "cc", "bcc"];
// const transportFields = ["port", "host", "authMethod", "secure", "connectionTimeout", "greetingTimeout", "socketTimeout", "pool", "maxConnections", "maxMessages", "rateDelta", "rateLimit", "proxy"];
// const authFields = ["type","user","pass", "type", "clientId", "clientSecret", "refreshToken", "accessToken", "expires", "accessUrl", "serviceClient", "privateKey"]; // auth


Meteor.methods({
  sendSMTPEmail: async function (appId, emails, subject, html) {
		SimLog.path({appId, emails, subject, html});
    check(appId, Match.DocumentId);
    check(emails, [String]);
    check(subject, String);
    check(html, String);

    const user = Meteor.user();

    SystemRoles.checkHasRight('email', 'app', appId, Meteor.user(), 411); // if can view data, can send emails that are configured in app.

    const app = Applications.findOne(appId, {fields: {_id: 1, smtp: 1, hasSmtp: 1}});
    const senderEmail = Users.getEmail(Meteor.user());
    const from = Users.getName(Meteor.user()) + " <" + senderEmail + ">";
    emails.push(senderEmail); // add itself last as confirmation (UI reflects that discreetely)

    try{
      return app.hasSmtp && await sendSMTPEmail(app.smtp, from, emails, subject, html);
    }catch(e){
      console.error("ERROR SENDING EMAILS", e);
      throw new Meteor.Error("Error while sending email", "An error occured while sending emails", JSON.stringify(e));
    }
  }
});


// a bit inspired from http://smtpwebrelay.mayetsoft.fr/
export async function sendSMTPEmail(smtp, from, to, subject, html){
  SimLog.path({smtp, from, to, subject, html});
  check(smtp, Match.ObjectIncluding({host: String, port: Match.OneOf(String, Number), user: String, pass: String}));
  check(from, String);
  check(to, [String]);
  check(subject, String);
  check(html, String);

  if(to.length > 0){
    const transport = {
      pool: !!(to.length > 1), // true if more than one recipient
      disableFileAccess: true,
      host: smtp.host,
      port: smtp.port,
      secure: (smtp.port == 465), //https://nodemailer.com/smtp/
      auth: {
        user: smtp.user,
        pass: smtp.pass
      }
    };
    // attachments not supported yet
    //message.attachments = req.body.attachments; // attachments cannot be encrypted by the current server

    // console.log("build email message", {from, subject, html});
    const transporter = nodemailer.createTransport(transport, { from, subject, html }); // default from shared by every message
    transporter.use('compile', inlineBase64({cidPrefix: 'base64converted_'}));
    transporter.use('compile', htmlToText()); // if there is no text information but html is provided, use the nodemailer plugin to generate a plain text version

    // verify transport configuration
    try{
      await transporter.verify();
    }catch(error){
      throw new Meteor.Error("SMTP details could not be validated");
    }

    // ready to process sending
    // try{
      // send all individual emails
     // TODO add try catch within the loop and keep retrying for each email address? (or do we assume each failure is permanent as currently?)
    for (let k = 0; k < to.length; k++) {
      await transporter.sendMail({ to: to[k]}); // subject, html currently set in transporter for every message, TODO change that once we have a templating system
      // console.log("sent email to ", to[k]);
      //TODO create a generic "progress" collection with a taskId returned to the client and update it here
      await delay(50); // rate limit to let other server function run as well
    }
    return to.length;
    // }catch(exception){
    //   console.error("Error sending emails",  exception);
    //   throw new Meteor.Error("Error: "+ exception.message, exception);
    // }
  }
}
