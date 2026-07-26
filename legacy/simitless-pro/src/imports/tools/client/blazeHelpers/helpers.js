import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';


Template.registerHelper("currentYear", function(){
  return new Date().getFullYear();
});

Template.registerHelper("getThumbnailUrl", function(doc){
  if(doc){
    if(doc && doc.tn && doc.tn.length > 0){
      return doc.tn[0].url;
    }else{
      return doc.url;
    }
  }
  // else if(Meteor.isDevelopment){{{
  //   console.warn("Cannot get thumbnail from image as it does not exist.")
  // }
});

Template.registerHelper("getThumbnailKey", function(doc){
  if(doc){
    if(doc && doc.tn && doc.tn.length > 0){
      return doc.tn[0].key;
    }else{
      return doc.key;
    }
  }
  // else if(Meteor.isDevelopment){
  //   console.warn("Cannot get thumbnail from image as it does not exist.")
  // }
});

Template.registerHelper("getThumbnailHeight", function(doc){
  if(doc){
    if(doc && doc.tn && doc.tn.length > 0){
      return doc.tn[0].height;
    }else{
      return doc.height;
    }
  }
  // else if(Meteor.isDevelopment){{
  //   console.warn("Cannot get thumbnail from image as it does not exist.")
  // }
});
