import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import Mousetrap from 'mousetrap';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './filePreview.html';
import './filePreview.css';
import '/imports/style/backgroundblur.css'

Template.filePreview.onCreated(function(){
  this.showPlayer = new ReactiveVar(false);
  this.currentFile = new ReactiveVar(this.data.file);
});

Template.filePreview.events({
  "click .event_downloadFile": function(event, template){
    stopEvent(event, template, this);
    Meteor.call("getSignedUrl", template.data.file.key, (error, signedUrl)=>{
      if(!processError(error,281) && signedUrl){
        $(`<a href="${signedUrl}" target="_blank" rel="noopener" download="${template.data.file.name}"></a>`)[0].click();
      }
    });
  },
  "click .event_toggleAudioPlayer": function(event, template){
    stopEvent(event, template, this);
    if(template.showPlayer.get()){
      // hide player
      template.showPlayer.set(false);
    }else{
      // show player, load file and play
      template.showPlayer.set(true);
      Meteor.call("getSignedUrl", template.data.file.key, (error, signedUrl)=>{
        if(!processError(error,427) && signedUrl && template.$('.target_audioElement').length > 0){
          template.$('.target_audioElement').html('<audio controls class="w-100" style="min-width: 400px;"><source src="' + signedUrl + '" type="' + template.data.file.type + '"></audio>');
          const player = template.find('.target_audioElement audio');
          if(player) player.play();
        }
      });
    }
  },
  "click .event_toggleVideoPlayer": function(event, template){
    stopEvent(event, template, this);
    if(template.showPlayer.get()){
      // hide player
      template.showPlayer.set(false);
    }else{
      // show player, load file and play
      template.showPlayer.set(true);
      Meteor.call("getSignedUrl", template.data.file.key, (error, signedUrl)=>{
        if(!processError(error,428) && signedUrl && template.$('.target_videoElement').length > 0){
          template.$('.target_videoElement').html('<video controls class="w-100" style="min-width: 400px;"><source src="' + signedUrl + '" type="' + template.data.file.type + '"></video>');
          const player = template.find('.target_videoElement video');
          if(player) player.play();
        }
      });
    }
  },
  "click .event_previewPopup": async function(event, template){
    stopEvent(event, template, this);
    // const button = template.$(".event_previewPopup");
    // const prevButtonContent = deactivatebutton(button);

    const context = new ReactiveVar(template.data);
    template.autorun(()=>{
      context.set(_.extend({}, Template.currentData(),{
        file: template.currentFile.get(),
        changeFile: (newFile)=>{
          template.currentFile.set(newFile);
        }
      }));
    });
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.popupPreview, {data: ()=>{
      return context.get();
    }, onTop: true, transparentBg: true, width: 'large', backdrop: undefined, customClass: 'previewImageBox'});
    // reactivatebutton(button, prevButtonContent);
  },
});

/////////////////////////////////// TODO migrate siblingNav to a callback and boolean indicator hasNext, hasPrevious
Template.popupPreview.helpers({
  hasPreviousImage: function(file, siblingNav){
    return  _.indexOf(siblingNav, _.findWhere(siblingNav, {url: file.url})) > 0;
  },
  hasNextImage: function(file, siblingNav){
    return _.indexOf(siblingNav, _.findWhere(siblingNav, {url: file.url})) < siblingNav.length-1;
  },
  fileIndex: function(file, siblingNav){
    return _.indexOf(siblingNav, _.findWhere(siblingNav, {url: file.url}))+1;
  }

});

function navImage(file, siblingNav, step, repeat, callback){
  if(step == "home" || step === 0){
    if(siblingNav.length > 0){
      callback(siblingNav[0]);
    }
  }else if(step == "end"){
    if(siblingNav.length > 0){
      callback(siblingNav[siblingNav.length-1]);
    }
  }else{
    const index = _.indexOf(siblingNav, _.findWhere(siblingNav, {url: file.url}));
    if(step < 0){
      if(index+step >= 0){
        callback(siblingNav[index+step]);
      }else if(repeat){
        callback(siblingNav[siblingNav.length - 1]);
      }
    }else if(step > 0) {
      if(index+step < siblingNav.length){
        callback(siblingNav[index+step]);
      }else if(repeat){
        callback(siblingNav[0]);
      }
    }
  }
}

Template.popupPreview.onCreated(function () {
  this.isPlaying = new ReactiveVar(false);
  this.isRepeat = new ReactiveVar(false);
  this.playingInterval = new ReactiveVar(3);
  this.remainingTillNext = new ReactiveVar(3);
  this.intervalId = null;
  this.remainingInterval = null;

  this.autorun(()=>{
    if(this.playingInterval.get()< 1) this.playingInterval.set(1);
  });

  this.autorun(()=>{
    if(this.intervalId){
      Meteor.clearInterval(this.intervalId);
      Meteor.clearInterval(this.remainingInterval);
      this.intervalId = null;
      this.remainingTillNext.set(this.playingInterval.curValue);
    }
    if(this.isPlaying.get()){
      this.intervalId = Meteor.setInterval(()=>{
        if(
          (_.indexOf(this.data.siblingNav, _.findWhere(this.data.siblingNav, {url: this.data.file.url})) <  this.data.siblingNav.length-1)
           || this.isRepeat.curValue) { // hasNextImage
          navImage(this.data.file, this.data.siblingNav, 1, this.isRepeat.curValue, this.updateView);
        }else{
          this.isPlaying.set(false);
        }
        this.remainingTillNext.set(this.playingInterval.curValue);
      }, this.playingInterval.get()*1000);

      this.remainingInterval = Meteor.setInterval(()=>{
        this.remainingTillNext.dec();
      }, 1000);
    }
  });
});

Template.popupPreview.onRendered(function () {
  Mousetrap.bind(['home'], (event)=>{
    navImage(this.data.file, this.data.siblingNav, "home", this.isRepeat.get(), this.updateView);
  });
  Mousetrap.bind(['up','pageup','left','shift+tab','backspace','esc','escape'], (event)=>{
    navImage(this.data.file, this.data.siblingNav, -1, this.isRepeat.get(), this.updateView);
  });
  Mousetrap.bind(['down','pagedown','right','tab','enter','return','space'], (event)=>{
    navImage(this.data.file, this.data.siblingNav, 1, this.isRepeat.get(), this.updateView);
  });
  Mousetrap.bind(['end'], (event)=>{
    navImage(this.data.file, this.data.siblingNav, "end", this.isRepeat.get(), this.updateView);
  });

  this.updateView = (newFile)=>{
    this.$(".imagePreview").fadeOut('fast', ()=>{
      this.data.changeFile(newFile);
    });
  };
});

Template.popupPreview.events({
  'click .event_downloadFile': function(event, template){
    stopEvent(event, template, this);
    Meteor.call('getSignedUrl', template.data.file.key, function(error, signedUrl){
      if(!processError(error,426) && signedUrl){
        $(`<a href="${signedUrl}" target="_blank" rel="noopener" download="${template.data.file.name}"></a>`)[0].click();
      }
    });
  },
  'click .event_previousImage': function(event, template){
    stopEvent(event, template, this);
    navImage(template.data.file, template.data.siblingNav, -1, template.isRepeat.get(), template.updateView);
  },
  'click .event_nextImage': function(event, template){
    stopEvent(event, template, this);
    navImage(template.data.file, template.data.siblingNav, 1, template.isRepeat.get(), template.updateView);
  },
  'click .event_playImage': function(event, template){
    stopEvent(event, template, this);
    template.isPlaying.toggle();
  },
  'click .event_loopPlayImage': function(event, template){
    stopEvent(event, template, this);
    template.isRepeat.toggle();
  },
  'click .event_playImageFaster': function(event, template){
    stopEvent(event, template, this);
    console.log("event", event);
    if(event.shiftKey){
      template.playingInterval.dec(10);
    }else if(event.ctrlKey){
      template.playingInterval.dec(5);
    }else{
      template.playingInterval.dec();
    }
  },
  'click .event_playImageSlower': function(event, template){
    stopEvent(event, template, this);
    console.log("event", event);
    if(event.shiftKey){
      template.playingInterval.inc(10);
    }else if(event.ctrlKey){
      template.playingInterval.inc(5);
    }else{
      template.playingInterval.inc();
    }
  },
});

Template.popupPreview.onDestroyed(function () {
  Mousetrap.unbind(['home','up','pageup','left','shift+tab','backspace','esc','escape','down','pagedown','right','tab','enter','return','space','end']);
});
