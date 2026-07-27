import { SystemRoles } from '/imports/security/systemRoles.js';
// Code inspired from doctorpangloss:admin

Meteor.methods({
  'runAdminCode': async function (funct) {
    check(funct, String);
    if(!SystemRoles.isInSystemRole(this.userId, "simitless-servercode")){
      throw new Meteor.Error(503, 'Permission denied.');
    }
    console.log("ADMIN RUNING SERVER SIDE CODE", funct.toString());
    try{
      const ret = await eval('(' + funct + ')()');
      return ret;
    }catch(e){
      console.log("ERROR RUNING ADMIN CODE", e);
    }
    console.log("ADMIN RUNING SERVER SIDE CODE - DONE");
  }
});
