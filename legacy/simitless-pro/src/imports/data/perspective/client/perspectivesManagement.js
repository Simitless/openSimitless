import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { LocalPerspectives, SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import { FilterTools } from '/imports/data/input/filterTools.js';
import { Router } from '/imports/router/';
import '/imports/tools/client/templateImport/';
import './perspectivesManagement.html';

Template.perspectivesManagement.onCreated(function(){
  this.subscribe("perspectives.typeId", this.data.type._id, 10);
});

Template.perspectivesManagement.events({
  "click .event_savePerspective": async function(event, template){
    stopEvent(event, template, this);
    const perspective = _.pick(template.data.perspective, 'appId', 'typeId', 'limit', 'sort', 'group', 'filter', 'columns', 'text'); // remove id so that inserted object can create its own // no skip for saving
    if(perspective.filter && perspective.filter.length > 0){
      for(let i = 0; i < perspective.filter.length; i++) {
        if('ro' in perspective.filter[i]){
            delete perspective.filter[i].ro;
        }
      }
    }

    perspective.display = template.data.overrideVar && template.data.overrideVar.get();
    console.log("save override", perspective.display, template.data.overrideVar);

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt({
      size: 'small',
      title: Locale.translate('perspective_prompt_name'),
      backdrop: undefined,
      callback: (result) => {
        if (result === null) {
        } else {
          perspective.name = result;
          Meteor.callWithLock("savePerspective", perspective, async (error, result) => {
            processError(error,207);
            if(!error && result){
              const {default: toastr} = await import('/imports/tools/client/toastr.js');
              toastr.success( Locale.translate('perspective_saved_success', {perspective_name: perspective.name}), Locale.translate('perspective_saved_success_title'));
            }
          });
        }
      }
    });
  },
  'click .event_defaultPerspective': function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show');
    const perspective = template.data.perspective;
    if(perspective && perspective._id){
      LocalPerspectives.remove({ _id: perspective._id});
    }
  },
  'click .event_clearPerspective': function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show');
    const perspective = template.data.perspective;
    if(perspective && perspective._id){
      const newSearchContent = {
        appId: template.data.app._id,
        typeId: template.data.type._id,
        selectMode: perspective.selectMode,
        embedded: perspective.embedded,
        parentId: perspective.parent && perspective.parent._id,
        // use default automatic fill
        // text: "",
        // sort: FilterTools.defaultSortFilter,
        // filter: [],
      };

      if(LocalPerspectives.findOne({_id: perspective._id})){
        newSearchContent._id = perspective._id;
        LocalPerspectives.update({_id: perspective._id}, newSearchContent);
      }else{
        LocalPerspectives.insert(newSearchContent);
      }

      template.data.overrideVar.set({});
    }
  },
  // 'click .event_goToSearchEdit': function(event, template){
  //   stopEvent(event, template, this);
  //   Router.setQueryParam({edit: 'perspective'});
  //   template.$('.event_goToSearchEdit').closest('.show').removeClass('show'); // ??
  // },
});

Template.loadPerspectiveItem.events({
  'click .event_goToUrl': function(event, template){
    stopEvent(event, template, this);
    const path = `/a/${template.data.app.urlid}/type/${template.data.type._id}/?edit=perspective.${template.data.item._id}`;
    Router.go(path); // need to go there manually with javascript because of the nested a elements through which events bubble up and the mechanism to prevent empty href links
  },
  "click .event_loadPerspective": function(event, template){
    stopEvent(event, template, this);

    const perspectiveContent = template.data.item;

    const urlParam = Router.getQueryParam('ppv') || Router.getQueryParam('search');
    if(urlParam && urlParam != perspectiveContent._id || !urlParam){
      Router.setQueryParam({ppv: null, search: null});

      const currentPerspective = template.data.perspective;
      if(currentPerspective && currentPerspective._id && LocalPerspectives.findOne({_id: currentPerspective._id})){
        // erase url search in case it was loaded
        LocalPerspectives.update(
          {_id: currentPerspective._id},
          { $set: _.extend({},
              _.pick(currentPerspective, '_id', 'skip', 'limit', 'sort', 'group', 'filter', 'columns', 'text', 'appId', 'typeId', 'selectMode', 'embedded', 'parentId'),
              _.pick(perspectiveContent, 'skip', 'limit', 'sort', 'group', 'filter', 'columns', 'text', 'appId', 'typeId', 'selectMode', 'embedded', 'parentId')
            )
          }
        );
      }else{
        const newPerspective = _.pick(perspectiveContent, 'skip', 'limit', 'sort', 'group', 'filter', 'columns', 'text');
        newPerspective.appId = template.data.app._id;
        newPerspective.typeId = template.data.type._id;

        // set context from whatever information we have here
        newPerspective.selectMode = currentPerspective && currentPerspective.selectMode || undefined;
        newPerspective.embedded = currentPerspective && currentPerspective.embedded || undefined;
        newPerspective.parentId = currentPerspective && currentPerspective.parentId || undefined;
        LocalPerspectives.insert(newPerspective);
      }

      if(perspectiveContent && perspectiveContent.display){
        this.overrideVar.set(perspectiveContent.display);
      }
    }
    template.$('.event_loadPerspective').closest('.show').removeClass('show'); // close menu
  },
  "click .event_deletePerspective": function(event, template){
    stopEvent(event, template, this);
    const perspective = template.data.item;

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

        Meteor.callWithLock("deletePerspective", perspective._id, async (error, result) => {
          processError(error,208);
          if(!error && result){
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success("Saved perspective '"+perspective.name+"' has been removed.", "Delete successful")
          }
        });
      }
    });
  },
  "click .event_sharePerspective": function(event, template){
    stopEvent(event, template, this);
    const perspective = template.data.item;

    if(!perspective.public){
      Meteor.callWithLock("sharePerspective", perspective._id, true,processErrorLoc(209));
    }else{
      // if the creator of the perspective is not the one removing it, add confirmation as only the creator can share it again
      console.log("perspective", perspective);
      if(perspective.by == Meteor.userId()){
        Meteor.callWithLock("sharePerspective", perspective._id, false, processErrorLoc(210));
      }else{
        new Confirmation({
          message: Locale.translate('perspective_unshare_confirmation'),
          title: Locale.translate('perspective_unshare_confirmation_title'),
          cancelText: Locale.translate('button_cancel'),
          okText: Locale.translate('perspective_unshare_confirmation_button'),
          success: false // whether the button should be green or red
        }, (result) => {
          if (result) {
            Meteor.callWithLock("sharePerspective", perspective._id, false, processErrorLoc(653));
          }
        });
      }
    }
  },
  "click .event_setDefaultSearch": function(event, template){
    stopEvent(event, template, this);
    const perspective = template.data.item;
    Meteor.callWithLock("defaultPerspective", perspective._id, !perspective.default, processErrorLoc(211));
  },
});


Template.publicPerspectives.onCreated(function(){
  this.subscribe("perspectives.public", this.data.type._id, 5);
});
