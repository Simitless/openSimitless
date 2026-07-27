import { Template } from 'meteor/templating';

Template.registerHelper("formatIntLocale", function (integer) {
    return parseInt(integer).toLocaleString();
});

Template.registerHelper("formatIntToCheckboxChecked", function (integer) {
    return (integer && integer != 0) ? true : false;
});

Template.registerHelper("encodeURIComponent", function(url){
  return encodeURIComponent(url);
});

Template.registerHelper("bootstrapColumnsClassesSpread", function(num){
  if (num) {
    const nb = Math.max(Math.round(12 / num), 3);
    if (nb > 6)
      return "col-md-6 offset-md-3"
    else if (nb > 3)
      return "col-md-" + nb
    else
      return "col-lg-" + nb;
  }
});

Template.registerHelper("websiteProtocol", function(website){
  if(!_.isEmpty(website)){
    if(website.startsWith("http")){
      return website;
    }else{
      return "http://"+website;
    }
  }else return null;
});
