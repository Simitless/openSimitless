import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { EditLocks } from '/imports/database/collections/editlocks.js';

Meteor.methods({
  lockField: function (inputId) {
    SimLog.path({connectionId: this && this.connection && this.connection.id, inputId: inputId});
    check(this.connection, Object);
    check(inputId, String);
    if(this.connection && this.connection.id){
      const user = Meteor.user();
      EditLocks.upsert({
        inputId: inputId
      },
      {
        inputId: inputId,
        userId: user._id,
        userName: user.profile && user.profile.name || user.username || user.emails && user.emails[0] && user.emails[0].verified && user.emails[0].address,
        connectionId: this.connection.id
      });
    }else{
      console.warn("lockField called with no connection info", this);
    }
  },
  unlockField: function (inputId) {
    SimLog.path({connectionId: this && this.connection && this.connection.id, inputId});
    check(this.connection, Object);
    check(inputId, String);
    if(this.connection && this.connection.id){
      EditLocks.remove({inputId: inputId});
    }else{
      console.warn("unlockField called with no connection info", this);
    }
  },
});
