import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import '/imports/components/client/filePreview.js';
import '/imports/tools/uploadZone/client/uploadZone.js';
import './file.html';

Template.data_file.onCreated(function(){
  this.showUpload = new ReactiveVar(false);
});

Template.data_file.helpers({
  uploadArguments: function(data, kickback, directiveName, inline, icon){
    const up = {
      slingshotDirective: directiveName || "data",
      authorizationContext: {wsId: data.orgId, appId: data.appId, typeId: data.typeId, dataId: data._id},
      thumbnail: { quality: 0.5, size: "300x300"}, // only apply to images, ignored otherwise
      // compressImage: { quality: 0.5 },
      size: (!!inline)?"inline":"small",
      icon,
      afterUpload: async (details) => {
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success(Locale.translate('doc_replaced', {details_name: details.name}), Locale.translate('doc_uploaded_title'));
        await kickback.update(details); //TODO implement checks on server side to check the file details against what is in storage
      }
    };
    return up;
  },
  parseForceSize: (value)=>{
    return value && value.replace(/[\'\(\):\\\s]/, '') || null;
  }
});

Template.data_file.events({
  "click .event_deleteFile": function(event, template){
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('doc_delete_confirm'),
      title: Locale.translate('doc_delete_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, async function (result) {
      if(result) await template.data.kickback.update(null);
    });
  },
  "click .event_toggleShowUpload": function(event, template){
    stopEvent(event, template, this);
    template.showUpload.toggle();
  }
});

Template.search_file.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});


Template.settings_file.onCreated(function(){
  /////////////////////////TODO ///////////////////////////// split and check there is length
  this.hVal = new ReactiveVar();
  this.wVal = new ReactiveVar();
  this.hUnit = new ReactiveVar('px');
  this.wUnit = new ReactiveVar('%');

  this.autorun(()=>{
    const context = Template.currentData();

    const height = context.type && context.type.opts && context.type.opts.imgH && context.type.opts.imgH.split && context.type.opts.imgH.split(' ');
    const width = context.type && context.type.opts && context.type.opts.imgW && context.type.opts.imgW.split && context.type.opts.imgW.split(' ');
    if(height && height.length > 1){
      this.hVal.set(Number.parseFloat(height[0]));
      this.hUnit.set(height[1] || 'px');
    }else{
      this.hVal.set(null);
      this.hUnit.set('px');
    }
    if(width && width.length > 1){
      this.wVal.set(Number.parseFloat(width[0]));
      this.wUnit.set(width[1] || 'px');
    }else{
      this.wVal.set(null);
      this.wUnit.set('%');
    }
  });
});

Template.settings_file.helpers({
  cssUnits: ()=>{ return ['px','%','em','ex','ch','re','vw','vh','vmin','vmax','cm','mm','in','pt','pc']; }
});

Template.settings_file.events({
  'focus/blur/change/input .event_setImgH': throttleInput(function setImgH(event, template){
    stopEvent(event, template, this);
    const value = event.target.value;
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.imgH != value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.imgH", (!!value && (value + ' ' + template.hUnit.get())) || null, processErrorLoc(615));
    }
  }, {focus: lockField, blur: unlockField}),
  'focus/blur/change/input .event_setImgW': throttleInput(function setImgW(event, template){
    stopEvent(event, template, this);
    const value = event.target.value;
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.imgW != value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.imgW", (!!value && (value + ' ' + template.wUnit.get())) || null, processErrorLoc(616));
    }
  }, {focus: lockField, blur: unlockField}),
  'click .event_setHeightUnit': function(event, template){
    stopEvent(event, template, this);
    if(template.hUnit.get() != this){
      template.hUnit.set(this);
      const value = template.$('event_setImgH').value;
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.imgH", (!!value && (value + ' ' + template.hUnit.get())) || null, processErrorLoc(615));
    }
  },
  'click .event_setWidthUnit': function(event, template){
    stopEvent(event, template, this);
    if(template.wUnit.get() != this){
      template.wUnit.set(this);
      const value = template.$('event_setImgW').value;
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.imgW", (!!value && (value + ' ' + template.wUnit.get())) || null, processErrorLoc(616));
    }
  },
});
