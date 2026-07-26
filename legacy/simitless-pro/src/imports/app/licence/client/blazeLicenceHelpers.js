import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';

Locale.addSource('licences');


Template.registerHelper("licenceImage", function(licenceCode){
  if(licenceCode) return Locale.translate("licence_code_"+licenceCode+"_image");
});

Template.registerHelper("licenceText", function(licenceCode){
  if(licenceCode) return Locale.translate("licence_code_"+licenceCode+"_text");
});

Template.registerHelper("licenceName", function(licenceCode){
  if(licenceCode) return Locale.translate("licence_code_"+licenceCode+"_name");
});

Template.registerHelper("licenceUrl", function(licenceCode){
  if(licenceCode) return Locale.translate("licence_code_"+licenceCode+"_url");
});
