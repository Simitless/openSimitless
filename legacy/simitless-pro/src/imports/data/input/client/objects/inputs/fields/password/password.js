import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import copy from 'copy-to-clipboard';
import './password.html';

function init(){
  this.showPassword = new ReactiveVar(false);
}

Template.data_password.onCreated(init);
Template.edit_password.onCreated(init);


const events = {
  // 'mousedown .event_revealValue, touchstart .event_revealValue': function(event, template){
  //   stopEvent(event, template, this);
  //   template.showPassword.set(true);
  // },
  // 'mouseup .event_revealValue, touchend .event_revealValue': function(event, template){
  //   stopEvent(event, template, this);
  //   template.showPassword.set(false);
  // },
  'click .event_revealValue': function(event, template){
    stopEvent(event, template, this);
    template.showPassword.toggle();
  },
}

Template.data_password.events(_.extend({}, events, {
  "focus/blur/change/input .event_dataValue": throttleInput(FieldEvents.updatdataFieldEventMap_fn, {focus: lockField, blur: unlockField, processChangeAsInput: true}),
  'click .event_genValue': async function(event, template){
    stopEvent(event, template, this);
    const { generatePassword } = await import('/imports/tools/generatePassword.js');
    await template.data.kickback.update(generatePassword());
    template.showPassword.set(true); // show the new password
  },
  'click .event_copyPassword': async function(event, template){
    stopEvent(event, template, this);

    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    if(copy(template.data.value,{
        debug: Meteor.isDevelopment,
        message: Locale.translate('data_press_copy'),
      })){
        toastr.success(Locale.translate('data_copied'))
    }else{
      toastr.error(Locale.translate('data_cannot_copy'));
    }
  }
}));
Template.edit_password.events(_.extend({}, events, {
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(FieldEvents.updateDefaultValueEventMap_fn, {focus: lockField, blur: unlockField, processChangeAsInput: true}),
  'click .event_genValue': async function(event, template){
    stopEvent(event, template, this);
    const { generatePassword } = await import('/imports/tools/generatePassword.js');
    try{
      await Meteor.callWithLockAsyc("updateSetting", "type", template.data.type._id, "defVal", generatePassword());
      template.showPassword.set(true); // show the new password
    }catch(error){
      processError(error,608);
    }
  },
  'click .event_copyPassword': async function(event, template){
    stopEvent(event, template, this);

    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    if(copy(template.data.type.defVal,{
        debug: Meteor.isDevelopment,
        message: Locale.translate('data_press_copy'),
      })){
        toastr.success(Locale.translate('data_copied'))
    }else{
      toastr.error(Locale.translate('data_cannot_copy'));
    }
  }
}));
Template.search_password.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});


// Template.data_password.helpers({
//   obscure: (value) => {
//     return value.replace(/./g, '*');
//   }
// });




//   {{#if both inline (not editable)}}
  //   {{#unless (not (hasValue value))}}
  //     <a class="inline-control readonly pseudoValid {{#if hasValue value}}event_revealValue{{else}}disabled{{/if}}" href="#"
  //       style="box-shadow: none; text-shadow: inherit;" target="_blank" rel="noopener" title="{{value}}">
  //       {{#if instance.showPassword.get}}{{value}}{{else}}{{obscure value}}{{/if}} <a href="#" class="event_copyPassword"><i class="far fa-copy"></i></a>
  //       <!-- <i class="far fa-eye-slash noprint m-2"></i> <i class="far fa-eye noprint m-2"></i> -->
  //     </a>
  //   {{/unless}}
  // {{else}}
