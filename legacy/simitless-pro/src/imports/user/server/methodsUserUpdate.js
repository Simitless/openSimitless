import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Accounts } from '/imports/security/accounts/server/enhancedAccounts.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import ensureAccountFields from '/imports/security/accounts/server/ensureAccountFields.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.methods({
  createUserOnServer: function(options) {
    check(options, {
      email: Match.EMail,
      password: {
        algorithm: String,
        digest: String,
      },

      lang: Match.OneOf(...Locale.availableLanguages),
      name: Match.Maybe(String),
      employer: Match.Maybe(String),
      position: Match.Maybe(String),
    });

    const newOptions = {
      email: options.email,
      password: options.password,
      profile: {}
    };
    if(options.lang) newOptions.profile.lang = options.lang;
    if(options.name) newOptions.profile.name = options.name;
    if(options.employer) newOptions.profile.employer = options.employer;
    if(options.position) newOptions.profile.position = options.position;

    // Create user. result contains id and token.
    const userId = Accounts.createUser(newOptions);
    if (! userId) {
      // safety check. createUser is supposed to throw on error. send 500 error instead of sending a verification email with empty userid.
      throw new Meteor.Error(500,"createUser failed to insert new user");
    }

      const userFields = ensureAccountFields(Meteor.users.findOne(userId));
      if(userFields){ // is there anything to be migrated?
        Meteor.users.update({_id: userId}, userFields);
      }

    // Send a email address verification email in case the context permits it
    Accounts.sendVerificationEmail(userId, options.email);
  },
  updateUsername:function(username){
    SimLog.path({username});
    check(username, Match.NonEmptyString);
    SystemRoles.checkLogged();
    try{
      Accounts.setUsername(Meteor.userId(), username);
    }catch(exception){
      throwError(5160, {username: username});
    }
  },
  sendVerificationEmail:function(email){
    SimLog.path({email});
    check(email, Match.EMail);
    SystemRoles.checkLogged();
    Accounts.sendVerificationEmail(Meteor.userId(), email);
  },
  addEmailUser:function(email){
    SimLog.path({email});
    check(email, Match.EMail);
    SystemRoles.checkLogged();
    Accounts.addEmail(Meteor.userId(), email);
    Accounts.sendVerificationEmail(Meteor.userId(), email);
  },
  removeEmailUser:function(email){
    SimLog.path({email});
    check(email, Match.EMail);
    SystemRoles.checkLogged();
    Accounts.removeEmail(Meteor.userId(), email);
  },
  setUserDistributor: function(userId, distrib){
    SimLog.path({userId, distrib});
    check(userId, Match.DocumentId);
    check(distrib, {
      periods: Number,
      rate: Number,
      active: Boolean,
    });
    if(SystemRoles.isInSystemRole(Meteor.user(), 'simitless-distrib')){
      const user = Meteor.users.findOne(userId, {fields: {distrib: 1}});

      if(user){
        const now = new Date().toISOString();
        distrib.change = now;

        if(distrib.active){
          if(!(user.distrib && user.distrib.active)){
            if(!(user.distrib && user.distrib.start)){
              distrib.start = now;
            }
          }
          // console.log("set user distributor", user._id, user.distrib, distrib);
          Meteor.users.update({_id: userId}, {$set: {distrib}});
        }else{
          if(user.distrib && user.distrib.active){
            // console.log("remove user distributor", user._id, user.distrib, {active: false, end: now});
            Meteor.users.update({_id: userId}, {$set: {"distrib.active": false, "distrib.end": now}});
          }
          // console.log("no change", user.distrib);
        }
      }
    }
  }
});
