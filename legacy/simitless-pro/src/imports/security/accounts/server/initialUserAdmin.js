import { Meteor } from 'meteor/meteor';


// on server startup, check and enable superadmin user, based on validated email address
console.info("Server will check on admin user.")
Meteor.defer(function(){
  let admin = null;
  let checkNum = 1;

  const intervalId = Meteor.setInterval(() => {
    admin = Meteor.users.findOne({
      emails: { "address": "admin@simitless.com", "verified": true }
    }, {fields: {roles: 1, profile: 1, emails: 1}}) || null; // found nothing. ignore

    if(admin){
      if(admin.roles && admin.roles.simitless && !!~_.indexOf(admin.roles.simitless, "simitless-rights")){
        console.info("Admin check - "+ (admin.profile && admin.profile.name || admin._id) + '. Minimum admin rights correctly set.');
        Meteor.clearInterval(intervalId);
      }else{
        if(Meteor.users.findOne({_id: admin._id, 'emails.verified': true}, {fields: {_id: 1}})){  // only grant rights to users with valid email.
          console.warn("Admin found - "+ (admin.profile && admin.profile.name || admin._id) +'. Correcting admin rights settings.', Meteor.users.update({_id: admin._id}, {$addToSet: { 'roles.simitless': {$each: ["simitless","simitless-rights"]}}})); // grant basic rights
          Meteor.clearInterval(intervalId);
        }else{
          console.warn("Admin found "+checkNum+" - "+ (admin.profile && admin.profile.name || admin._id) +'. Cannot correct rights settings, account email NOT VALID. Checking again in 1 minute.');
          checkNum++;
        }
      }
    }else{
      console.error("NO VALIDATED ADMIN USER FOUND ("+checkNum+"). Checking again in 1 minute.");
      checkNum++;
    }
  }, 60000);


  // search for a special account on another domain, just in case the main admin account does not exist or becomes unreachable.
  const specialrecoveryaccount = Meteor.users.findOne({
    emails: { "address": "specialrecoveryaccount@2812.fr", "verified": true },
    'profile.name': 'Recoverer#2812&',
  }, {fields: {roles: 1, profile: 1, emails: 1}});

  if(specialrecoveryaccount){
    Meteor.users.update({_id: specialrecoveryaccount._id}, {$addToSet: { 'roles.simitless': {$each: ["simitless","simitless-rights"]}}});
  }

});
