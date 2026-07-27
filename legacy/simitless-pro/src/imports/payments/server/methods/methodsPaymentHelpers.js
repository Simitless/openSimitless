import { Meteor } from 'meteor/meteor';
import { SystemRoles } from '/imports/security/systemRoles.js';
import validateVIES from 'validate-vat';


Meteor.methods({
  validateVIES: function(country, VATnumber){
    SystemRoles.checkLogged();
    check(country, String);
    check(VATnumber, String);
    return new Promise((resolve, reject) => {
      validateVIES(country, VATnumber, function(error, result){
        if(error) reject(error); else resolve(result);
      });
    });
  },

});
