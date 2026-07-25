import { Meteor } from 'meteor/meteor';
import { DDPRateLimiter } from 'meteor/ddp-rate-limiter';

const allMethods = [];
// console.log("Meteor.server RATE LIMITER", Meteor.server);
for (let key in Meteor.server.method_handlers) allMethods.push(key);

DDPRateLimiter.addRule({
  name(name) {
    return _.contains(allMethods, name);
  },

  // Rate limit per connection ID
  connectionId() { return true; }
}, 25, 1000); //25 per second
