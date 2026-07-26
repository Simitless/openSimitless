import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Session } from 'meteor/session';
import { ValidationErrors } from '/imports/tools/client/validationColors/';
import './translationSwitch.html'


Template.registerHelper("languageFilledStatus", (app, type, value)=>{
  const labels = type.labels;
  const langs = _.union([app.lang],app.langs);
  let hasAll=true, hasOne=false;
  for (var i = 0; i < langs.length; i++) {
    if(labels && labels[langs[i]] && labels[langs[i]][value]){
      hasOne = true;
    }else{
      hasAll = false;
    };
  }
  return ValidationErrors.css.box[(hasAll)? 'valid': ((hasOne) ? 'warn' : 'error' )];
});


Template.translationSwitch.onCreated(function(){

  // if the currently selected language is not anymore in the app languages
  // (most likely has ben removed), then reset the selected language to default app language
  this.autorun(()=>{
    const context = Template.currentData();

    // reset language selection switch if the language is not available in the app
    const langs = _.union([context.app.lang], context.app.langs || []);
    if(!~langs.indexOf(Session.get("editLang"+context.app._id))){
      Session.set("editLang"+context.app._id, null);
    }
  });
});


Template.translationSwitch.events({
  'click .event_switchLang': function(event, template){
    stopEvent(event, template, this);
    Session.set("editLang"+template.data.app._id, this.toString())
    template.$('.show').removeClass('show');
  },
});
