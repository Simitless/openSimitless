import { Meteor } from 'meteor/meteor';
import { DDP } from 'meteor/ddp-client';
import { Accounts } from 'meteor/accounts-base';
import mergeUserAccounts from '/imports/security/accounts/server/mergeUserAccounts.js';
import setupCollection from '/imports/database/collections/tools/setup.js';


// forbid user modifing their own document
setupCollection(Meteor.users);

// Client side account creation is disabled by default, the method createUserOnServer is used instead
Accounts.config({ forbidClientAccountCreation: true });

/////////////////////////////////////// ANONYMOUS LOGIN ////////////////////////////////////////////

Accounts.registerLoginHandler("anonymous", function(options) {
  if (!(!options || !options.anonymous || Meteor.userId())) {
    const guest = Accounts.insertUserDoc(options, {});
    return { userId: guest };
  }
});

/////////////////////////////////////// LOGIN STATE SERVER (loggedIn, signedUp) /////////////////////////////////////////////

Accounts.isLoggedIn = function () {
  return (!! Meteor.userId());
};

Accounts.isSignedUp = function (user = Meteor.user()) {
  // if (user === undefined) {
  //   user = Meteor.user();
  // }
  if (user) {
    // If accounts-password is installed and the user has a username, or at
    // least one email address, then they are signed up.
    if (user && user.services && user.services.password &&
      (typeof (user.username) === 'string' ||
      (user.emails && user.emails[0] &&
      typeof (user.emails[0].address) === 'string'))) {
      return true;
    }

    // if( _.intersection(
    //   ServiceConfiguration.configurations.find().map(config => config.service),
    //   _.keys(user.services)
    // ).length > 0) {
    //   return true;
    // }
  }
  return false;
};

// Add a client-only `loginStateSignedUp` property to the current user record
// and keep it updated to refect whether the user has signed up
Meteor.publish(null, function () {
  if (this.userId){
    let updateFunc = this.added.bind(this);
    const updateLoginStateSignedUp = ()=>{
      //console.log("OBSERVER 3 UPDATED");
      const user = Meteor.users.findOne({_id: this.userId});
      // user has been removed, so no need to change.
      // Also Accounts.isSignedUp() would call Meteor.user() if the user it is passed is falsey, and that would trigger an console error about needing to use this.userId instead.
      if(user){
        updateFunc('users', this.userId, {loginStateSignedUp: Accounts.isSignedUp(user)});
        updateFunc = this.changed.bind(this);
      }
    }

    const userObserverStopper = Meteor.users.find({ _id: this.userId }).observeChanges({
      added: updateLoginStateSignedUp,
      changed: updateLoginStateSignedUp
    });

    // const configsObserverStopper = ServiceConfiguration.configurations.find().observe({
    //   added: updateLoginStateSignedUp,
    //   removed: updateLoginStateSignedUp
    // });

    this.onStop(function(){
      userObserverStopper.stop();
      // configsObserverStopper.stop();
    });

    this.ready();
  }
});

///////////////////////////////////////////////////// LOGIN HANDLES //////////////////////////////////////////////////////////////


// The first time a user logs in, we set his hasLoggedIn property so that we don't accidentally merge his account if his "resume" service is removed.
Accounts.onLogin(function (attempt) {
  if (attempt.user && ! attempt.user.hasLoggedIn) {
    Meteor.users.update(attempt.user._id, {$set: { hasLoggedIn: true }});
  }
});

const AttemptingUser = { // allows passing the user between functions for each DDP connections
  get: function (attempt){ return DDP._CurrentInvocation.get().accountsMultipleAttemptingUser; },
  set: function (attempt, user){ DDP._CurrentInvocation.get().accountsMultipleAttemptingUser = user;}
};


// don't show what appened to the user
Accounts.validateLoginAttempt(function(attempt) {
  if (attempt.error) {
    const reason = attempt.error.reason;
    if (reason === "User not found" || reason === "Incorrect password") {
      throw new Meteor.Error(403, Locale.translate("accounts_error_loginForbidden"));
    }
  }
  return attempt.allowed;
});


const mergeUserErrorReason = 'New login not needed. Service will be added to logged in user.';

Accounts.validateLoginAttempt(function (attempt) { // Workaround a meteor bug when adding the validateLoginAttempt handler
  if (!attempt.user || !attempt.methodName) {
    // Don't do anything if the login handler can't even provide a user object or a method name.
    return attempt.allowed;
  }else if(! Meteor.userId() || attempt.user._id === Meteor.userId()){
    // Don't do anything if there is no user currently logged in or they are attempting to login as themselves.
    return attempt.allowed;
  }else{
    let attemptingUser = AttemptingUser.get(attempt);
    if (! attemptingUser) {
      let attemptingUserId = Meteor.userId();
      // Don't do anything if there is no user currently logged in or they are attempting to login as themselves.
      if (! attemptingUserId || attempt.user._id === attemptingUserId) {
        return attempt.allowed;
      }
      attemptingUser = Meteor.users.findOne(attemptingUserId);
    }

    if (attemptingUser.services && attemptingUser.services[attempt.type]) { // Don't do anything if the logged in user already has credentials on the service
      return attempt.allowed;
    }

    AttemptingUser.set(attempt, attemptingUser);

    // This is the case we care about. A logged in user is attempting to login to a new service.
    // A user should be merged if they have never logged in.
    // If they have never logged in, they won't have a "resume" service and they won't have the `hasLoggedIn` property.
    if (!(attempt.user.services && attempt.user.services.resume) && !(attempt.user.hasLoggedIn)) {
      throw new Meteor.Error(Accounts.LoginCancelledError.numericError, mergeUserErrorReason);
    }

    // A user should be merged if they have never logged in. If they have never logged in, they won't have a "resume" service.
    if (Accounts.isSignedUp(attemptingUser) && (attempt.user.services && attempt.user.services.resume)) {
      throw new Meteor.Error('user-exists-logout-first', "That user already has an account. To switch to that account, sign out first.");
    }
    return true;
  }
});


Accounts.onLogin(function(attempt) {
  const attemptingUser = AttemptingUser.get(attempt);
  if (attemptingUser) {
    /////////////////////////////////////// ACCOUNTS ANONYMOUS ////////////////////////////////////////////
    if ((attemptingUser.services && _.size(attemptingUser.services) === 1 && attemptingUser.services.resume)) {
      // isAnonymous?
      if(attemptingUser._id != Meteor.userId()){
        mergeUserAccounts(attemptingUser, Meteor.user());
      }
    }
  }
});

Accounts.onLoginFailure(function(attempt) {
  const attemptingUser = AttemptingUser.get(attempt);
  if (attemptingUser) {
    if (!attempt.error ||
      !attempt.error.error || !attempt.error.reason ||
      attempt.error.error !== Accounts.LoginCancelledError.numericError ||
      attempt.error.reason !== mergeUserErrorReason) {
      return;
    }
    const serviceName = attempt.type;
    const serviceData = attempt.user.services[serviceName];

    // Repin any pinned oauth credentials to the logged in user
    if (serviceName !== "password" && serviceName !== "resume") {
      _.each(_.keys(serviceData), function(key) {
        const value = serviceData[key];
        if (OAuthEncryption && OAuthEncryption.isSealed(value)) {
          value = OAuthEncryption.seal(OAuthEncryption.open(value, attempt.user._id),  attemptingUser._id);
        }
        serviceData[key] = value;
      });
    }

    Meteor.users.remove(attempt.user._id);

    // Copy the serviceData into Meteor.user.services[serviceName]
    const setAttrs = {};
    _.each(serviceData, function(value, key) {
      setAttrs["services." + serviceName + "." + key] = value;
    });

    // Non-destructively merge profile properties
    _.each(_.omit(attempt.user.profile, _.keys(attemptingUser.profile || {})), function(value, key) {
      setAttrs["profile." + key] = value;
    });

    // Non-destructively merge emails
    if (attempt.user.emails) {
      setAttrs.emails = _.uniq((attemptingUser.emails || []).concat(attempt.user.emails), false, function (email) {
        return email.address;
      });
    }

    // Non-destructively merge email verification tokens
    if (attempt.user.services && attempt.user.services.email && attempt.user.services.email.verificationTokens) {
      setAttrs["services.email.verificationTokens"] = _.uniq(((
        attemptingUser.services && attemptingUser.services.email && attemptingUser.services.email.verificationTokens
      ) || []).concat(attempt.user.services.email.verificationTokens), false, function (tokenRecord) {
        return tokenRecord.token;
      });

    }

    // Non-destructively merge top-level properties
    const attemptTop = _.omit(attempt.user, _.keys(attemptingUser || {}));
    delete attemptTop.profile; // handled above
    delete attemptTop.emails; // handled above
    delete attemptTop.services; // handled above
    _.each(attemptTop, function(value, key) {
      setAttrs[key] = value;
    });

    Meteor.users.update(attemptingUser._id, { $set: setAttrs });
  }
});

/////////////////////////////////////////////////////// EXPORT Accounts ///////////////////////////////////////////////////////////

export { Accounts };
