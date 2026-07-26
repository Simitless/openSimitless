import { Meteor } from 'meteor/meteor';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SimLog } from '/imports/tools/simlog.js';
import { WebhooksLogs } from '/imports/database/collections/webhookslogs.js';
import {check, Match} from '/imports/security/extendCheck.js';

//import { WebhooksLogsFunctions } from '/imports/admin/server/methodsWebhooksLogs.js';

export const WebhooksLogsFunctions = { // WebhooksLogsFunctions.logWebhookCall(webhookCall, error, context)
  logWebhookCall: function(webhook, error, context){
    SimLog.path({webhook, error, context}); //appState
    // check(webhook, Match.Maybe(Object));
    WebhooksLogs.insert({webhook, error, context, on: (new Date()).toISOString()});
  },
  deleteWebhookCalls: function(callerId, userId, webhookId){
    SimLog.path({callerId, userId, webhookId});
    check(webhookId, Match.DocumentId);
    if(SystemRoles.isInSystemRole(userId, 'simitless-webhooks'))
      WebhooksLogs.remove(webhookId);
    else throw new Meteor.Error(404, "No user", "No user were found for this id, username or email.");
  },
  deleteAllWebhookCalls: function(callerId, userId){
    SimLog.path({callerId, userId});
    // check(arguments, [Match.Any]);
    if(SystemRoles.isInSystemRole(userId, 'simitless-webhooks'))
      WebhooksLogs.remove({});
    else throw new Meteor.Error(404, "No user", "No user were found for this id, username or email.");
  }
}


Meteor.methods({
  // logWebhook: function(webhook, appState){
  //   SimLog.path({webhook}); //appState
  //   check(webhook, Match.Maybe(Object));
  //   check(appState, Match.Maybe(Object));
  //   WebhooksLogsFunctions.logWebhook(Meteor.userId(), Meteor.userId(), webhook, appState);
  // },
  deleteWebhookCalls: function(webhookId){
    SimLog.path({webhookId});
    check(webhookId, String);
    SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-webhooks');
    WebhooksLogsFunctions.deleteWebhookCalls(Meteor.userId(), Meteor.userId(), webhookId);
  },
  deleteAllWebhookCalls: function(){
    SimLog.path({});
    check(arguments, [Match.Any]);
    SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-webhooks');
    WebhooksLogsFunctions.deleteAllWebhookCalls(Meteor.userId(), Meteor.userId());
  }
});
