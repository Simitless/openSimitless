import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Invitations } from '/imports/database/collections/invitations.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publishComposite("header.invitations", {
    find: function() {
      SimLog.publish(this, {});
      check(arguments, [Match.Any]);
      return Meteor.users.find({_id: this.userId, emails: {$exists: true}}, {fields: {_id: 1, emails: 1}});
    },
    children: [
      { find: function(user) {
        check(user, Match.ObjectIncluding({_id: Match.DocumentId}));
				return Invitations.find({ email: {$in: _.compact(user.emails.map(function(email){if(email.verified) return email.address;})) }}, { limit: 1 });
			}},
    ]
});

Meteor.publish("header.invitations.count", function () {
  SimLog.publish(this, {});
  try{
  	check(arguments, [Match.Any]);
  	if(this.userId){
      const user = Meteor.users.findOne({_id: this.userId, emails: {$exists: true}}, {fields: {_id: 1, emails: 1}});
      if(user && user.emails && _.isArray(user.emails)){
        return new Counter("HeaderInvitationC",  Invitations.find({ email: {$in: _.compact(user.emails.map(function(email){if(email.verified) return email.address;})) }}) );
      }else this.ready();
  	}else{
  		this.ready();
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("invitations", {
    find: function() {
      SimLog.publish(this, {});
      check(arguments, [Match.Any]);
      return Meteor.users.find({_id: this.userId, emails: {$exists: true}}, {fields: {_id: 1, emails: 1}});
    },
    children: [
      {
        find: function(user){ check(user, Match.ObjectIncluding({_id: Match.DocumentId})); return Invitations.find({ email: {$in: _.compact(user.emails.map(function(email){if(email.verified) return email.address;})) }}); },
        children: [
          { find: function(invitation) { check(invitation, Match.ObjectIncluding({_id: Match.DocumentId})); return Workspaces.find({ _id: invitation.orgId}, {fields: {name: 1, icon: 1, wl: 1, lang: 1, langs: 1}}); }},
          { find: function(invitation) { check(invitation, Match.ObjectIncluding({_id: Match.DocumentId})); return Applications.find({ _id: invitation.appId}, {fields: {icon: 1, i18n: 1, lang: 1, langs: 1}}); }},
        ]
      }
    ]
});
