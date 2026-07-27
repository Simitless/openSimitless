import { Meteor } from 'meteor/meteor';
import { Facts } from 'meteor/facts-base';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SyncedCron } from 'meteor/littledata:synced-cron';

// permissions for publishing fact on the server  https://stackoverflow.com/questions/39002192/is-meteor-using-the-mongo-oplog
Facts.setUserIdFilter((userId)=>{return SystemRoles.isInSystemRole(userId, "simitless-status")});

SyncedCron.config({
  log: true, // Log job run details to console
  logger: null, // Use a custom logger function (defaults to Meteor's logging package)
  collectionName: 'cronHistory', // Name of collection to use for synchronisation and logging
  utc: true, // Default to using localTime, we want to use UTC
  /*
    TTL in seconds for history records in collection to expire
    NOTE: Unset to remove expiry but ensure you remove the index from
    mongo by hand

    ALSO: SyncedCron can't use the `_ensureIndex` command to modify
    the TTL index. The best way to modify the default value of
    `collectionTTL` is to remove the index by hand (in the mongo shell
    run `db.cronHistory.dropIndex({startedAt: 1})`) and re-run your
    project. SyncedCron will recreate the index with the updated TTL.
  */
  collectionTTL: 172800 // 48 hours
});


// start cronjobs
SyncedCron.start();

// add CORS
  // Listen to incoming HTTP requests, can only be used on the server
  // based on https://enable-cors.org/server_meteor.html
WebApp.rawConnectHandlers.use(function(req, res, next) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
  res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,content-type');
  return next();
});
