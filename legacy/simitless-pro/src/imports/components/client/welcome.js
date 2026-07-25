import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { loadChat, isChatLoaded } from '/imports/tools/client/loadchat.js';
import Users from '/imports/tools/users.js';
import '/imports/tools/client/transition/transition.js';
import './welcome.html';
import './welcome.scss';
import './screenshotFrame.scss';
import '/imports/style/animate.css';
import '/imports/style/squareButtons.css';
import '/imports/style/roundedBtn.css';
import { installPrompt } from '/imports/tools/client/installable/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';

const changeFreq = 5000;

// check if user has content to adapt starting buttons
// async function getUserContentWhenReady(){
//   try{
//     Meteor.userHasContent.set(await Meteor.callAsync('userHasContent'));
//   }catch(error){
//     processError(error,659);
//   }
// }

Template.welcome.onCreated(function(){
  // ensure global user content tracking variable is set if it has not been before
  // if(Meteor.userHasContent === undefined) Meteor.userHasContent = new ReactiveVar();
  // getUserContentWhenReady(); // trigger fetching content but don't wait here

  // caroussel
  this.models = new ReactiveVar();
  this.currentModelName = new ReactiveVar({ name: Locale.translate('home_welcome_app_default')});
  this.modelNames = [{name: Locale.translate('home_welcome_app_default')}];
  this.modelNameIndex = 0;

  this.getMoreModels = ()=>{
    if(!document.hidden){
      this.models.set(null); // reset the screen, then the return value of getModelsNames will set the new values
      const lang = Locale.currentUserLocaleOrDefault()
      if(lang){
        Meteor.call("getModelsNames", lang, (error, modelNames)=>{
          if(!processError(error, 456) && modelNames){
            // console.log("modelNames", modelNames);
            this.modelNames = _.shuffle(modelNames);
            this.models.set(this.modelNames);
            this.modelNameIndex = 0;

            if(!this.runInterval){
              this.nextModel();
              this.runInterval = Meteor.setInterval(this.nextModel, changeFreq);
            }
            // this.currentModelName.set(this.modelNames[0]);
          }
        });
        // if(!isChatLoaded.get()){
        //   Meteor.defer(()=>{
        //     loadChat();
        //   });
        // }
      }
    }
  };

  // console.log("MODELS TEMPLATE", this);
  this.nextModel = ()=>{  // change model
    if(this.modelNames.length > 1){
      this.currentModelName.setInObject({fadeOut: true});
      Meteor.setTimeout(()=>{  // clean up screen before changing text
        // go to next while the next is too long to display
        // while(this.modelNames[this.modelNameIndex] && this.modelNames[this.modelNameIndex].name && this.modelNames[this.modelNameIndex].name.length > 50){
        // }
        this.modelNameIndex = (this.modelNameIndex+1 >= this.modelNames.length)? 0 : this.modelNameIndex+1;
        this.currentModelName.set(this.modelNames[this.modelNameIndex]);
      }, 100);
    }
  }

  // Meteor.setTimeout(()=>{ // start the carousel of possible models only after a few seconds to lighten up initial load

    // this.getMoreModels();

    this.autorun(()=>{
      if(Locale.currentUserLocaleOrDefault()){this.getMoreModels();}
    });

    this.subInterval = Meteor.setInterval(this.getMoreModels, 10*changeFreq);

  // }, 1000);
});

Template.welcome.helpers({
  prepWordsForAnimation: function(text){
    Template.instance().counter = 0;
    return text && text.split(' ') || [];
  },
  prepTextForAnimation: function(text){
    return text && text.split('') || [];
  },
  preventSpaces: function(letter){
    return letter.replace(/\s/, '_');
  },
  isChatLoaded: function(){
    return isChatLoaded.get();
  },
  defaultScreenshotNum: function(appDate){
    return `//${Meteor.settings.public.servers.assets}/\screenshots/\screenshot${appDate && ((appDate.name && appDate.name.length)%4 +1) || 2}.png`;
  },
  nextCounter: function(){
    return ++Template.instance().counter;
  },
  frameId: function(currModelId){
    return (currModelId && currModelId.length > 0 && currModelId[currModelId.length-1].charCodeAt()%4)+1;
    // return Math.round(Math.random()*3)+1;
  }
});

Template.welcome.events({
  'click .event_dismissWelcome': function(event, template){
    $('#headerDrawer.drawer.open').drawer("hide");
  },
  'click .event_loadChat': function(event, template){
    stopEvent(event, template, this);

    // TODO propose help from workspace support contact details if in a workspace instead of directly loading chat...
    if(!isChatLoaded.get() || !Tawk_API){
      template.$('.event_loadChat').html('<i class="fas fa-spinner fa-pulse fa-lg"></i>')
      loadChat({toggleOpen: true});
    }else Tawk_API.toggle();
  },
  'click .event_changeLanguage': async function (event, template) {
		stopEvent(event, template, this);
    await import('/imports/components/client/languageSelect.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.languageSelect,{width: "medium"});
	},
  'click .event_openLogin': function (event, template) {
  	stopEvent(event, template, this);
    Router.setQueryParam({ls: 'sign-in'});
  },
  'click .event_scrollDown': function(event, template) {
  	stopEvent(event, template, this);
    document.body.scrollBy({top: Math.round(window.innerHeight*0.75), behavior: "smooth"});
  },
  'click .event_viewIntroVideo': async function(event, template) {
  	stopEvent(event, template, this);
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    //Other youtube demo content  nOeuGByf7xk
    bootbox.alert({
      size: "large",
      message: '<iframe width="100%" height="450" src="https://www.youtube.com/embed/oAT85B_icgg?autoplay=1&modestbranding=1" frameborder="0" allowfullscreen></iframe>',
      backdrop: undefined,
      buttons: {
        ok: {
          label: '<i class="fas fa-times"></i>',
          className: 'btn btn-outline-secondary'
        },
      }
    });
  },
  'click .event_installPWA': function(event, template){
    stopEvent(event, template, this);
    installPrompt();
  }
});


Template.welcome.onDestroyed(function(){
  Meteor.clearInterval(this.runInterval);
  Meteor.clearInterval(this.subInterval);
});
