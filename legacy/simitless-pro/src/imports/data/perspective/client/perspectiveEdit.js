import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { Router } from '/imports/router/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import delay from '/imports/tools/delay.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import './perspectiveEdit.html';

Template.perspectiveEdit.onCreated(function(){
  this.newValues = new ReactiveVar({});
});

Template.perspectiveEdit.helpers({
  updatablePerspective: (perspective)=>{
    const template = Template.instance();
    return _.extend({}, perspective, template.newValues.get(), {
      update: (field, value)=>{
        template.newValues.setInObject({[field]: value});
      }
    });
  },
  overrideCallback: function(){
    const template = Template.instance();
    return {
      callback: function(override){
        template.newValues.setInObject({display: _.extend({overriddenDisplayType: true}, override)});
        template.$('.show').removeClass('show');
      }
    }
  },
  hasChanged: (updatedPerspective, perspective, newValues)=>{
    const keys = _.keys(newValues);
    if(_.keys(newValues).length > 0){
      for (let i = 0; i < keys.length; i++) {
        if(! _.isEqual(updatedPerspective[keys[i]], perspective[keys[i]])){
          return true;
        }
      }
    }
    return false;
  }
});

Template.perspectiveEdit.events({
  'click .event_overridePerspective': async function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_overridePerspective");
    const prevButtonContent = deactivatebutton(button);
    await delay(200);
    template.newValues.set(
      _.extend(
        _.pick(template.data.currentPerspective, 'limit', 'sort', 'text', 'filter', 'columns', 'group', 'display'),
        {display: template.data.currentOverrideVar.get()}
      )
    );
    await delay(300);
    import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
      toastr.success("Current view sesting have been loaded into perspective '"+template.data.perspective.name+"'. Please check and click \"Save\" below to confirm overriding the current perspective.", "Loading successful")
    });
    reactivatebutton(button, prevButtonContent);
  },
  'change .event_toggleDefault': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("defaultPerspective", this.updPersp._id, !this.updPersp.default, processErrorLoc(655));
  },
  'change .event_togglePublic': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("sharePerspective", this.updPersp._id, !this.updPersp.public, processErrorLoc(656));
  },
  'focus/blur/change/input .event_changeName': throttleInput(function(event, template){
    stopEvent(event, template, this);
    if(template.data.perspective.name != event.target.value)
      template.newValues.setInObject({name: event.target.value});
  }),
  'focus/blur/change/input .event_setPageSize': throttleInput(function(event, template){
    stopEvent(event, template, this);
    template.newValues.setInObject({limit: Math.max(FilterTools.DEFAULTPAGE.MIN, Math.min(FilterTools.DEFAULTPAGE.MAX, event.target.value))});
  }),
  'focus/blur/change/input .event_textSearch': throttleInput(function(event, template){
    stopEvent(event, template, this);
    if(template.data.perspective.text != event.target.value)
      template.newValues.setInObject({text: event.target.value});
  }),
  'click .event_savePerspective': async function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_savePerspective");
    const prevButtonContent = deactivatebutton(button);

    const perspective = template.data.perspective;

    await Meteor.callWithLockAsync("savePerspective", _.extend({
      _id: perspective._id,
      appId: perspective.appId,
      typeId: perspective.typeId,
    }, template.newValues.get()));
    await delay(500);
    template.newValues.set({});
    await delay(500);
    import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
      toastr.success("Perspective '"+perspective.name+"' saved.", "Saved successful")
    });
    reactivatebutton(button, prevButtonContent);
  },
  "click .event_deletePerspective": function(event, template){
    stopEvent(event, template, this);
    const perspective = template.data.perspective;

    new Confirmation({
      message: Locale.translate('perspective_delete_confirmation'),
			title: Locale.translate('perspective_delete_confirmation_title'),
			cancelText: Locale.translate('button_cancel'),
			okText: Locale.translate('button_delete'),
      success: false // whether the button should be green or red
    }, (result) => {
      if (result) {

        // in case this exact perspective was loaded from url, unload before deleting
        if(Router.getQueryParam('ppv') == perspective._id) Router.setQueryParam({ppv: null});
        if(Router.getQueryParam('search') == perspective._id) Router.setQueryParam({search: null});

        Meteor.callWithLock("deletePerspective", perspective._id, (error, result) => {
          processError(error,657);
          if(!error && result){
            import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
              toastr.success("Saved perspective '"+perspective.name+"' has been removed.", "Delete successful")
            });
          }
        });
      }
    });
  },
});
