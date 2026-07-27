import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { uploadFile } from '/imports/tools/uploadZone/client/uploadFile.js';
import delay from '/imports/tools/delay.js';
import '/imports/tools/uploadZone/lib/updateFileQuotasMethod.js';
import './uploadZone.html';


Template.uploadZone.onCreated(function () {
  this.progressBars = new ReactiveVar([]);
  this.processing = new ReactiveVar(false);
});

Template.uploadZone.helpers({
  formats(slingshotDirective) {
    const allowed = Slingshot.getRestrictions(slingshotDirective).allowedFileTypes;
    if (allowed) return allowed.join(", ");
    else return null;
  },
  uploadingFiles(){
    //checks if any of the progress bars is not at 1 (not completed)
    return _.reduce(_.map(Template.instance().progressBars.get(), function (element, index, array) {
      if (element.progress() === 1) return false;
      else return true;
    }), function(memo, v){ return (v)? memo + 1 : memo; }, 0);
  },
});


Template.uploadZone.events({
  'change input[type="file"].event_uploadFileArea': async function(event, template){
    stopEvent(event, template, this);
    template.processing.set(true);
    const files = event.target.files;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      await uploadFile(file, template.data.slingshotDirective, template.data.authorizationContext, template.data.compressImage, template.data.thumbnail, template.data.afterUpload, template.progressBars, template.processing);
    }

    // give it some processing time before returning to normal in case something didn't work
    await delay(500);
    template.processing.set(false);

    console.log("done importing", template);
    if(template && template.data && template.data.afterAllDone){
      await delay(500);
      template.data.afterAllDone();
    }
  }
});
