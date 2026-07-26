import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import Users from '/imports/tools/users.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { initRichTextEditor } from '/imports/tools/client/tinymce/';
import sanitizeHtml from '/imports/tools/sanitizeHtml.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './editEmailSend.html';
import './editEmailSend.css';

Template.editEmailSend.onCreated(function(){
  this.emails = new ReactiveVar(this.data.emails);
});

Template.editEmailSend.onRendered(async function(){
  const template = this;
  template.jqeditor = template.$('.richTextEditor');
  // console.log("INIT RICH EDITOR", dataInputAutorun, eventProcessor, template);
  if(template.jqeditor && template.jqeditor.length > 0){
    template.editorElt = template.jqeditor[0];
    template.editorId = template.jqeditor[0].id;
    template.lockEvent = false; // lock events while updating to avoid double trigger of event updating value

    try{
      console.log("init rich text editor", {editorElt: template.editorElt, editorId: template.editorId, jqeditor: template.jqeditor, editor: template.editor});
      template.editor = await initRichTextEditor({
        target: template.editorElt,
        maximumImageFileSize : 204800, //200K images for emails
      });
    }catch(error){
      console.warn("Error initializing rich text editor, moving on...", error, template.editor);
    }
  }
});

Template.editEmailSend.onDestroyed(function(){
  if(this.editor && this.editor.destroy) this.editor.destroy();
});

Template.editEmailSend.helpers({
});

Template.editEmailSend.events({
  'click .event_closePopup': function(event, template){
    stopEvent(event, template, this);
    template.data.close();
  },
  'click .event_previewEmail': function(event, template){
    stopEvent(event, template, this);
    const subject = template.$('#emailSubject').value;
    const previewWindow = window.open("", subject, "toolbar=no,location=no,directories=no,status=no,menubar=no,scrollbars=yes,resizable=yes");
    previewWindow.document.body.innerHTML = sanitizeHtml((template.editor.getContent() || "").trim());
  },
  'click .event_removeEmail': function(event, template){
    stopEvent(event, template, this);
    template.emails.pullIndex(this.index);
  },
  'submit .event_sendEmail': function(event, template){
    stopEvent(event, template, this);
      const button = template.$(".target_sendEmail");
      const prevButtonContent = deactivatebutton(button);

      Meteor.callWithLock("sendSMTPEmail",
        /*appId:*/ template.data.app._id,
        /*emails:*/ template.emails.get(),
        /*subject:*/ event.target.emailSubject.value,
        /*html:*/ sanitizeHtml((template.editor.getContent() || "").trim()),
      (error, result)=>{
        processError(error,534, {confirm: true});
        reactivatebutton(button, prevButtonContent);
        if(!error){
          template.data.close();
        }
      });
  },
});
