import { Meteor } from 'meteor/meteor';
import { Accounts } from 'meteor/accounts-base';
import { Tracker } from 'meteor/tracker';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';


/////////////////////////////////////// LOGIN STATE CLIENT (loggedIn, signedUp) /////////////////////////////////////////////

Accounts._loggedIn = new ReactiveVar();
Tracker.autorun(function(){
  Accounts._loggedIn.set(!! Meteor.userId());
});
Accounts.isLoggedIn = () => {
  return Accounts._loggedIn.get();
};

Accounts._signedUp = new ReactiveVar();
Tracker.autorun(function(){
  // If the user is not logged in then they can't be signed in. Period.
  if (!Accounts.isLoggedIn()) {
    Accounts._signedUp.set(false);
  }else{
    const user = Meteor.user();
    if (!user || user.loginStateSignedUp === undefined) {
      Accounts._signedUp.set(false);
    }else{
      Accounts._signedUp.set(!!user.loginStateSignedUp);
    }
  }
});
Accounts.isSignedUp = () => {
  return Accounts._signedUp.get();
};

Accounts.isGuest = () => { return Accounts.isLoggedIn() && !Accounts.isSignedUp(); };


Template.registerHelper('Accounts', function(){
  return Accounts;
});

export { Accounts };
