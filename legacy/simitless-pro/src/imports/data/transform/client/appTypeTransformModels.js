import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import copy from 'copy-to-clipboard';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import sanitizeHtml from '/imports/tools/sanitizeHtml.js';
import { initRichTextEditor } from '/imports/tools/client/tinymce/';
import '/imports/tools/client/templateImport/';
import '/imports/data/transform/methodTransformModel.js';
import './appTypeTransformModels.html';
import './appTypeTransformModels.css';

//console.log("LOAD appTypeTransformModels.js");

Template.appTypeTransformModels.onCreated(function(){
  this.selectedModelId = new ReactiveVar();
  this.currentTypeEdit = this.data.type._id;
  this.autorun(()=>{
    const context = Template.currentData();

    // reset editor if type changes (Blaze re-uses templates)
    if(this.currentTypeEdit != context.type._id){
      this.selectedModelId = new ReactiveVar(null);
      this.currentTypeEdit = context.type._id;
    }

    if(context && context.type) this.subscription = this.subscribe("transformModels-full", context.type._id);
  });
});

Template.appTypeTransformModels.helpers({
  getModels: function(typeId){
    return TransformModels.find({typeId: typeId});
  },
  getModel: function(modelId){
    return TransformModels.findOne(modelId);
  },
});

Template.appTypeTransformModels.events({
  'click .event_createTransformModel': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("saveTransformModel", {
      appId: template.data.app._id,
      typeId: template.data.type._id,
      // name: '',
      // edit: 'editor',
      // content: '',
    }, function(error, modelId){
      if(!processError(error, 498)){
        Meteor.defer(()=>{
          template.selectedModelId.set(modelId);
        });
      }
    });
  },
  'change .event_selectEditModel': function(event, template){
    stopEvent(event, template, this);
    template.selectedModelId.set(event.target.value);
  },
  'blur/input .event_updateModelName': _.debounce(function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("saveTransformModel", {
      _id: template.selectedModelId.get(),
      name: event.target.value,
    }, processErrorLoc(501));
  },1500),
  'click .event_toggleModelOption': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("saveTransformModel", {
      _id: this.model._id,
      [this.optionName]: !this.model[this.optionName]
    }, processErrorLoc(646));
  },
  'click .event_deleteTransformModel': function(event, template){
    stopEvent(event, template, this);
    const currentModelId = template.selectedModelId.get();
    if(currentModelId){
      Meteor.callWithLock("deleteTransformModel", currentModelId, function(error, result){
        if(!processError(error, 499) && result){
          template.selectedModelId.set(null);
        }
      });
    }
  },
});

const editModelEvents = {
  'submit .event_updateHtml': function(event, template){
    stopEvent(event, template, this);
    if(template.changed.get()){
      Meteor.callWithLock("saveTransformModel", {
        _id: template.data.model._id,
        content: sanitizeHtml((template.editor.getContent() || "").trim()),
      }, (error, result)=>{
        if(!processError(error,503)){
          template.changed.set(false);
        }
      });
    }
  },
  'input .event_textChanged': _.debounce(function(event, template){
    stopEvent(event, template, this);
    if(template.data.model.content != event.target.value){
      template.changed.set(true);
    }
  },1000),
  'submit .event_updateText': function(event, template){
    stopEvent(event, template, this);
    console.log(event, template, this, event.target[1].value);
    if(template.changed.get()){
      Meteor.callWithLock("saveTransformModel", {
        _id: template.data.model._id,
        content: event.target[1].value,
      }, (error, result)=>{
        processError(error,503);
        template.changed.set(false);
      });
    }
  },
  'click .event_goToTransformModelEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+this.type._id+".transform"});
  },
  'click .event_addToTextField': function(event, template){
    stopEvent(event, template, this);
    //TODO check it may have an error here
    template.editor && template.editor.insertContent(this.tag + ' ');
  },
  'click .event_copyTag': async function(event, template){
    stopEvent(event, template, this);
    const value = this.tag;
    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    if(copy(value, {
        debug: Meteor.isDevelopment,
        message: 'Press #{key} to copy',
      })){
        toastr.success('"'+value + '" copied')
    }else{
      toastr.error("Cannot copy tag automatically, select and use ctrl+C");
    }
  },
};

Template.editTransformModel.onCreated(function(){
  this.changed = new ReactiveVar(this.data.changed || false);
  this.initialized = new ReactiveVar(false);
});

Template.editTransformModel.onRendered(function () {
  const template = this;

  template.autorun(async function(){
    const context = Template.currentData();
    template.initialized.set(false);
    // console.log("INIT RICHTEXT ?", context.model.rich, template.jqeditor);
    if(context.model.rich){
      if(!template.jqeditor){
        const signalChange = _.debounce(() => {
          if(template.initialized.curValue){
            template.changed.set(true);
          }
        }, 1000);

        template.jqeditor = template.$('.richTextEditor');
        // console.log("INIT RICH EDITOR", dataInputAutorun, eventProcessor, template);
        if(template.jqeditor && template.jqeditor.length > 0){
          template.editorElt = template.jqeditor[0];
          template.editorId = template.jqeditor[0].id;
          template.lockEvent = false; // lock events in editor library while updating to avoid double trigger of event updating value

          try{
            // console.log("init rich text editor", {editorElt: template.editorElt, editorId: template.editorId, jqeditor: template.jqeditor, editor: template.editor});
            template.editor = await initRichTextEditor({
              target: template.editorElt,
              setup: function (editor) {
                // editor.on('init', function (e) { editor.setContent('<p>Hello world!</p>'); });
                ['change', 'compositionend', 'cut', 'dragend', 'drop', 'input', 'keyup', 'paste', 'reset', 'submit', 'blur'].forEach((event)=>{
                  editor.on(event, signalChange);
                });
              },
            });

            // console.log("set value", template.editor, context.model.content);
            template.editor && template.editor.setContent && template.editor.setContent(context.model.content || '');
          }catch(error){
            if(template.editor && template.editor.destroy) template.editor.destroy();
            console.warn("Error initializing rich text editor, moving on...", error, editor);
          }
        }else{
          if(template.editor && template.editor.destroy) template.editor.destroy();
          template.editor = undefined;
          template.jqeditor = undefined;
        }
      }
    }else{
      if(template.editor && template.editor.destroy) template.editor.destroy();

      template.editor = undefined;
      template.editorId = undefined;
      template.editorElt = undefined;
      template.jqeditor = undefined;
    }

    Meteor.setTimeout(()=>{ // set initialized after the initial signalChange has been ignored
      template.initialized.set(true);
    }, 500);

  });

  template.autorun(()=>{
    const context = Template.currentData();
    // console.log("REFRESH MODEL CONTENT", context.model.rich, template.editor, context.model.content);
    if(context.model.rich){
      template.editor && template.editor.setContent && template.editor.setContent(context.model.content || '');
    }
  });

});

Template.editTransformModel.onDestroyed(function(){
  if(this.editor && this.editor.destroy) this.editor.destroy();
});


Template.editTransformModel.events(editModelEvents);


Template.editTransformModelListTypeTags.onCreated(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    if(context && context.type)
      this.subscription = this.subscribe("transformModels-names", context.type._id);
  });
});


Template.editTransformModelListTypeTags.events(editModelEvents);
