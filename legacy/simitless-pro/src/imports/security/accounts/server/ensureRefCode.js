import { Meteor } from 'meteor/meteor';


Meteor.startup(function(){
  Meteor.defer(function(){
    Meteor.users.find({refcode: {$exists: false}},{fields: {_id: 1}}).forEach((user)=>{ //
        // ensure referrer code
        let newRefCode;
        do{
            newRefCode = 'R-'+Random.id(4).toLowerCase();
        }while(Meteor.users.findOne({refcode: newRefCode},{fields: {_id: 1}}));
        Meteor.users.update({_id: user._id}, {$set: { 'refcode': newRefCode}});
        console.log("SET REFCODE FOR HISTORIC USERS", user._id, newRefCode);
    });
  });
});
