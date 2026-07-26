import { Meteor } from 'meteor/meteor';

// Initialization
Meteor.startup(function() {
  // Possibly publish more user data in order to be able to show add/remove buttons for 3rd-party services
  // Publish additional current user info to get the list of registered services
  Meteor.publish("userRegisteredServices", function() {
    return Meteor.users.find(this.userId, {fields: {services: 1}});
    /*
    if (userId) {
      var user = Meteor.users.findOne(userId);
      var services_id = _.chain(user.services)
        .keys()
        .reject(function(service) {return service === "resume";})
        .map(function(service) {return "services." + service + ".id";})
        .value();
      var projection = {};
      _.each(services_id, function(key) {projection[key] = 1;});
      return Meteor.users.find(userId, {fields: projection});
    }
    */
  });

});
