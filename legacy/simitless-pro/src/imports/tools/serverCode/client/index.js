// code inspired from https://atmospherejs.com/doctorpangloss/admin

global.ss = function(funct){
  console.log("ADMIN SERVER SIDE RUN ", funct.toString());
  Meteor.call('runAdminCode', funct.toString(), (e,r)=>{console.log(e,r)} );
  console.log("ADMIN SERVER SIDE RUN - DONE");
}

global.showjsonpopup = true;
