import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import {check, Match} from '/imports/security/extendCheck.js';

//Method call for email sending, it is specific because we dont want to specify the "to" to avoid exploits/abuse
Meteor.methods({
    sendFeedbackEmail: function (from, subject, text) {
      SimLog.path({from, subject});
      check(from, Match.Maybe(String));
      check(subject, Match.Maybe(String));
      check(text, Match.Maybe(String));

      this.unblock(); // Let other method calls from the same client start running, without waiting for the email sending to complete.

      Email.send({
          to: "feedback@simitless.com",
          from: "system@simitless.com",
          replyTo: from,
          subject: subject,
          text: text
      });

      return true;
    }
});
