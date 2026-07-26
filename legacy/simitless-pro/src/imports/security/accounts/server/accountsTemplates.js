import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import { Locale } from '/imports/locales/';
import { Accounts } from '/imports/security/accounts/server/enhancedAccounts.js';
import { OAuthEncryption } from 'meteor/oauth-encryption';


//////////////////////////////////  Add service ///////////////////////////////////////


const MigrationControlCollection = new Mongo.Collection("AccountsAddService._migrationControl");


// clean up database on startup
Meteor.startup(function(){ // returns false if the migration isn't run, or the number of users updated if it is.
  var addHasLoggedIn = MigrationControlCollection.findOne('addHasLoggedIn');
  if (addHasLoggedIn && addHasLoggedIn.startedAt) { return false; }
  if (!addHasLoggedIn) {
    try {
      MigrationControlCollection.insert({ _id: 'addHasLoggedIn' });
    } catch (err) {
      // Ignore duplicate key error thrown if already id already exists due to concurrent insertion attempts
      if (! (err.name === 'MongoError' && err.message.indexOf('E11000'))) {
        throw err;
      }
    }
  }
  const numAffected = MigrationControlCollection.update({_id: 'addHasLoggedIn', startedAt: { $exists: false }}, { $set: { startedAt: new Date(),} });
  // Only one server will return numAffected !== 0. When numAffect === 0,
  // The migration was already started (and possibly finished)
  if (numAffected === 0) { return false; }

  const numUsersUpdated = Meteor.users.update({ hasLoggedIn: { $exists: false }, 'services.resume': { $exists: true }}, { $set: { hasLoggedIn: true } });
  if (numUsersUpdated > 0) {
    console.log('accounts-add-service set hasLoggedIn = true for ' + numUsersUpdated + ' existing user(s).');
  }
  MigrationControlCollection.update({_id: 'addHasLoggedIn'}, {$set: {finishedAt: new Date()}});
  return numUsersUpdated;
});
