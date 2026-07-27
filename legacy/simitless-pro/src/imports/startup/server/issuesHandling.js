import { Meteor } from 'meteor/meteor';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.issueOngoing = new Mongo.Collection(null);

const issueKey = 'issueOngoing';

process.on('uncaughtException', function(error) {
    // handle the error safely
    console.error('UNCAUGHT EXCEPTION CAUGHT', error.message, error.stack);
    Meteor.call("logError", error, {environement: "server"}, (logErrorError, logErrorResult)=>{
      console.log("PROCESSING UNCAUGHT EXCEPTION", {error, logErrorError, logErrorResult});
    });

    // HERE WE LIST KNOWN EXTREME ERRORS THAT CAN OCCUR SO WE SWITCH SERVICE OFF AUTOMATICALLY
    if(error.message.indexOf("MongoError: failed to connect to server")){
      Meteor.issueOngoing.upsert({_id: issueKey},{status: true});
    }
});

Meteor.methods({
  // isIssueOngoing: function () {
  //   return Meteor.issueOngoing.findOne();
  // },
  setIssueOngoing: function(key, status){
    check(key, String);
    check(status, Match.OneOf(String, Boolean));
    if(key == Meteor.settings.emergencyKey){
      console.log("ISSUE ONGOING STATUS SET", status);
      if(status){
        Meteor.issueOngoing.upsert({_id: issueKey},{status});
      }else{
        Meteor.issueOngoing.remove({_id: issueKey});
      }
    }else throw new Meteor.Error("Wrong key", "The key provided does not allow setting emergency status.")
  },
});


const previousStatus = false;

// Publish the current size of a collection.
Meteor.publish('isIssueOngoing', function () {
  const handle = Meteor.issueOngoing.find().observeChanges({
    added: (id) => {
      console.log("ISSUE ONGOING ADDED", Meteor.issueOngoing.findOne());
      this.added(issueKey, issueKey,  Meteor.issueOngoing.findOne());
    },
    removed: (id) => {
      console.log("ISSUE ONGOING REMOVED", Meteor.issueOngoing.findOne());
      this.removed(issueKey, issueKey,  Meteor.issueOngoing.findOne());
    }

    // We don't care about `changed` events.
  });

  this.ready();
  this.onStop(() => handle.stop());
});
