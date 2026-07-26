import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';

Meteor.methods({
  // only to be used in the context of the info collect bot as it does not update history
  updateUserName:function(name){
    SimLog.path({name});
    check(name, String);
    Meteor.users.update({_id: Meteor.userId()}, {$set: {"profile.name": name}});
  },
  // doneInfoBot: function(){
  //   SimLog.path({});
  //   Meteor.users.update({_id: Meteor.userId()}, {$unset: {"profile.notInit": null}});
  // },
  // resetInfoBot: function(){
  //   SimLog.path();
  //   const user = Meteor.user();
  //   Meteor.users.update({_id: Meteor.userId()}, {$set: {"profile.notInit": true}}); //"profile.name": user.emails[0].address,
  // }
});
