import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';

export default Users = {
  collection: Meteor.users,
  get: function(userId){ if (userId) { return Meteor.users.findOne({_id: userId}); } },
  current: function(){ return Metor.user(); },
  currentId: function(){ return Meteor.userId(); },
  getEmail: function(user){
    const block = Users.getEmailBlock(user);
    return block && block.address;
  },
  getEmailBlock: function(user){
    // return the first validated email in priority else the first email altogether
    if(user && user.emails && user.emails.length > 0){
      for (let i = 0; i < user.emails.length; i++) {
        if(user.emails[i].verified){
          return user.emails[i];
        }
      }
      return user.emails[0];
    }
  },
  getCurrentEmail: function(){
    return Users.getEmail(Meteor.user());
  },
  getUsername: function(userId){
    if (userId) {
      let user = (userId._id && userId) || Meteor.users.findOne({_id: userId},{fields: {username: 1}});
      if (user)
        return user.username;
    }
    return "";
  },
  getRepresentationName: function(userId){
    if (userId){
      let user = (userId._id && userId) || Meteor.users.findOne({_id: userId},{fields: {profile: 1}});
      if(user && user.profile && user.profile.name){ // name first
        return user.profile.name;
      }else if (user && user.username){ // then username if no name
        return user.username;
      }else{ // then email if no username
        const block = Users.getEmailBlock(user);
        if(block && block.address){
          return block && block.address;
        }else{ // not registered, return the id
          return userId;
        }
      }
    }
    return "";
  },
  getName: function(userId){
    if (userId){
      let user = (userId._id && userId) || Meteor.users.findOne({_id: userId},{fields: {profile: 1}});
    // console.log("getName", user && user.profile && user.profile.name);
      if(user && user.profile && user.profile.name){
        return user.profile.name;
      }else{
        return Locale.translate('guest_username');
      }
    }
    return "";
  },
  currentHasName: function(){
    const user = Meteor.user();
    return user && user.profile && !s.isBlank(user.profile.name) && user.profile.name.indexOf('@') == -1;
  },
  getNameFromEmail: function(email){
    if(email){
      var user = Meteor.users.findOne({emails: {$elemMatch: {address: email}}}, {profile: 1});
      if(user)
        return s.prune(user.profile.name, 50);
    }
    return "";
  }
}


if(Meteor.isClient){
  import { Template } from 'meteor/templating';
  import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';

  Users.isCurrentUnverified = function(){
    const user = Meteor.user();
    return user && Accounts.isSignedUp() && ((user.emails && ( ( user.emails[0] && !user.emails[0].verified) || !user.emails[0])) || !user.emails);
  }

  Users.currentShowCookie = function(){
    var user = Meteor.user();
    return (
      !Accounts.isSignedUp() || (
        user && user.status && user.status.lastLogin && user.profile && user.profile.on
        && new Date(user.status.lastLogin) < new Date(user.profile.on).setYear(new Date().getFullYear())
      )
    );
  }

  Template.registerHelper("Users", function(){
    return Users;
  });
}
