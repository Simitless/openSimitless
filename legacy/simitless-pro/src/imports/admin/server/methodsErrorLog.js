import { Meteor } from 'meteor/meteor';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SimLog } from '/imports/tools/simlog.js';
import { ErrorLogs } from '/imports/database/collections/errorlogs.js';
import {check, Match} from '/imports/security/extendCheck.js';

export const LogError = {
  logError: function(callerId, userId, error, appState){
    SimLog.path({callerId, userId, error}); //appState
    // check(error, Match.Maybe(Object));
    // check(appState, Match.Maybe(Object));

    const err = {
      error: error,
      state: appState,
      on: (new Date()).toISOString(),
    }
    if(userId){
      err.user = Meteor.users.findOne({_id: userId}).username;
      err.by = userId;
    }
    ErrorLogs.insert(err);
  },
  deleteError: function(callerId, userId, errorId){
    SimLog.path({callerId, userId, errorId});
    check(errorId, Match.DocumentId);
    if(SystemRoles.isInSystemRole(userId, 'simitless-errors'))
      ErrorLogs.remove(errorId);
    else throw new Meteor.Error(404, "No user", "No user were found for this id, username or email.");
  },
  deleteAllError: function(callerId, userId){
    SimLog.path({callerId, userId});
    // check(arguments, [Match.Any]);
    if(SystemRoles.isInSystemRole(userId, 'simitless-errors'))
      ErrorLogs.remove({});
    else throw new Meteor.Error(404, "No user", "No user were found for this id, username or email.");
  }
}


Meteor.methods({
  logError: function(error, appState){
    SimLog.path({error}); //appState
    check(error, Match.Maybe(Object));
    check(appState, Match.Maybe(Object));
    LogError.logError(Meteor.userId(), Meteor.userId(), error, appState);
  },
  deleteError: function(errorId){
    SimLog.path({errorId});
    check(errorId, String);
    SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-errors');
    LogError.deleteError(Meteor.userId(), Meteor.userId(), errorId);
  },
  deleteAllError: function(){
    SimLog.path({});
    check(arguments, [Match.Any]);
    SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-errors');
    LogError.deleteAllError(Meteor.userId(), Meteor.userId());
  }
});
