import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Tracker } from 'meteor/tracker';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { Types } from '/imports/database/collections/types.js';
import { throttleInput, throttleLockValue } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import '/imports/style/textOverflow.css';
import sanitizeHtml from '/imports/tools/sanitizeHtml.js';
import { initRichTextEditor } from '/imports/tools/client/tinymce/';
import { templates } from './webContentTemplate.js';
import { defineAppColors } from '/imports/components/client/appColorsDefinition.js';
import './webcontent.html';

function genFakeEvent(id /*Element Id*/, origType /*focus, blur, change, input, keydown, keypress*/){
  return {
    currentTarget: {id},
    simulatedEvent: true, // non standard, just to recognize it one day
    handleObj: {origType},
    stopImmediatePropagation: ()=>{}, // avoid crash on event standard processing
    preventDefault: ()=>{},
    stopPropagation: ()=>{},
  };
}

function initRichVars(){
  this.value = new ReactiveVar();
  this.parentId = new ReactiveVar();
  this.app = new ReactiveVar();
}

function initRichEditor(dataInputAutorun, eventProcessor){ // will be called such as eventProcessor(event,template)
  return function(){
    const template = this;
    template.autorun(()=>{
      const context = Template.currentData();
      template.parentId.set(context.parent && context.parent._id || null); // this is just to detect context changes as html templates are sometimes reused but we don't want content to cross-update between records
      template.app.set(context.app) // use the fact this re-runs on each context change to get the app color for CSS
    });

    template.currentInit = { parentId: null, appId: null };
    template.autorun(async ()=>{
      const context = {parentId: template.parentId.get(), app: template.app.get()};
      //avoid reruns when not needed
      if(!template.currentInit.parentId || template.currentInit.parentId != context.parentId || !template.currentInit.appId || template.currentInit.appId != context.app._id){
        template.currentInit.parentId = context.parentId;
        template.currentInit.appId = context.app._id;

        // in case it's not the first time it runs, destroy
        if(template.editor && template.editor.destroy) template.editor.destroy();

        template.jqeditor = template.$('.richTextEditor');
        // console.log("INIT RICH EDITOR", dataInputAutorun, eventProcessor, this);
        if(template.jqeditor && template.jqeditor.length > 0){
          template.editorElt = template.jqeditor[0];
          template.editorId = template.jqeditor[0].id;
          template.lockEvent = false; // lock events while updating to avoid double trigger of event updating value

          try{
            // console.log("init rich text editor", {editorElt: template.editorElt, editorId: template.editorId, jqeditor: template.jqeditor, editor: template.editor});
            const bootstrap = (require('/imports/style/global/index.scss')).innerText;
            const content_style = [ bootstrap ];
            if(context.app.color){ content_style.push(defineAppColors(context.app.color)) }
            if(context.app.css){ content_style.push(context.app.css) }
            // console.log("content_style", content_style);
            template.editor = await initRichTextEditor({
              target: template.editorElt,
              plugins: 'print paste importcss searchreplace autolink directionality code visualblocks visualchars fullscreen image link media codesample table charmap hr pagebreak nonbreaking anchor toc insertdatetime advlist lists wordcount imagetools textpattern noneditable help charmap emoticons fontawesomepicker template', //quickbars autosave save preview
              toolbar: 'undo redo | bold italic underline strikethrough | fontselect fontsizeselect formatselect | alignleft aligncenter alignright alignjustify | outdent indent |  numlist bullist | forecolor backcolor removeformat | pagebreak | charmap emoticons fontawesomepicker template | fullscreen print | insertfile image media link anchor codesample | ltr rtl', // save preview
              // apiKey: Meteor.settings.public.n1ed.apikey,

              template_cdate_format: '%Y-%m-%d %H:%M:%S',
              template_mdate_format: '%Y-%m-%d %H:%M:%S',
              templates,
              fontawesomeUrl: 'https://assets.simitless.net/Font-Awesome-Pro/css/all.min.css',
              fontawesomePro: true, //default: false, enable or disable Pro vs Free font
              extended_valid_elements: 'span[*]',
              body_class: 'app-container',
              content_style,
              // visualblocks_default_state: true,
              setup: function (editor) {
                // editor.on('init', function (e) { editor.setContent('<p>Hello world!</p>'); });
                for (let event of ['change', 'compositionend', 'cut', 'dragend', 'drop', 'input', 'keyup', 'paste', 'reset', 'submit']) {
                  editor.on(event, _.debounce((e) =>{ if(!template.lockEvent) eventProcessor(genFakeEvent(template.editorId, 'input'), template); /* input has rate limiting to protect server load, change has not */ },100));
                  // still add some debounce to limit the number of genFakeEvent that is created
                }
                editor.on('blur', (e) =>{ if(!template.lockEvent) eventProcessor(genFakeEvent(template.editorId, 'blur'), template);  });
                editor.on('focus', (e) =>{ if(!template.lockEvent) eventProcessor(genFakeEvent(template.editorId, 'focus'), template);  });
              },
            });
          }catch(error){
            console.warn("Error initializing rich text editor, moving on...", error, template.editor);
          }
        }
      }
    });


    if(dataInputAutorun){
      template.autorun(dataInputAutorun);
      template.autorun(()=>{
        // console.log("template.value.get()", template.value.get());
        template.lockEvent = true;
        // console.log("EVENT LOCKED", template);
        template.editor && template.editor.setContent && template.editor.setContent(template.value.get());
        Meteor.setTimeout(()=>{
          template.lockEvent = false;
          // console.log("EVENT UNLOCKED", template);
        },100);
      });
    }
  }
}

function destroyRichEditor(){
  // console.log("DESTROY RICH EDITOR", this);
  this.lockEvent = true;
  if(this.editor && this.editor.destroy) this.editor.destroy();
}

Template.data_webcontent.onCreated(initRichVars);
Template.data_webcontent.onRendered(initRichEditor(
  function dataInputAutorun(){
    const context = Template.currentData();
    const template = Template.instance();
    template.value.set(throttleLockValue(template.editorId, context.value));
  },
  throttleInput(async function eventProcessor(event, template) { // focus/blur/change/input
    // if has editor & is not locked and the current parent record is the same as what was initially called (this can change when navigating sibling records. Without this, the value of one record propagate to the next...)
    if(template.editor && !template.lockEvent && template.parentId.get() == template.data.parent._id && !template.view.isDestroyed){
      const origVal = template.editor.getContent();
      const value = sanitizeHtml((origVal || "").trim()); // pre-sanitize
      // console.log("rich text save event", {event, template, value, lock: template.lockEvent, tId: template.parentId.get(), pId: template.data.parent._id});
      if(!value || value == "" || value == "<p><br></p>" || _.isEmpty(value) || s.isBlank(value)) console.warn("richtext is being erased", {origVal, value, template, event});
      await template.data.kickback.update(value);
    }else{
      // console.log("rich text editor already destroyed or locked or data item changed", {event, template, lock: template.lockEvent});
    }
  }, {focus: lockField, blur: unlockField, processChangeAsInput: true}) //bufferTime: 3000,
));

Template.data_webcontent.events({
  // "focus/blur/change/input .event_dataValue": throttleInput(FieldEvents.updatdataFieldEventMap_fn, {focus: lockField, blur: unlockField}),
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.parent.typeId});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId:  template.data.parent._id,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: template.data.type.tab? template.data.type._id: null,
      pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
    });
  },
});

Template.data_webcontent.onDestroyed(destroyRichEditor);

Template.edit_webcontent.onCreated(initRichVars);
Template.edit_webcontent.onRendered(initRichEditor(
  function dataInputAutorun(){
    const context = Template.currentData();
    const template = Template.instance();
    template.value.set(throttleLockValue(template.editorId, context.type.defVal));
  },
  throttleInput(function eventProcessor(event, template) {
    const value = sanitizeHtml((template.editor.getContent() || "").trim());
    if (template.data.type.defVal != value) {
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", value, processErrorLoc(482));
    }
  }, {focus: lockField, blur: unlockField})
));

// Template.edit_webcontent.events({
//   "focus/blur/change/input .event_typeDefaultValue":
// });

Template.edit_webcontent.onDestroyed(destroyRichEditor);

Template.search_webcontent.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});
