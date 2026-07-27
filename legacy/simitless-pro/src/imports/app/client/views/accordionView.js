import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { AppViewsConfig } from '/imports/app/viewsSettings.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Random } from 'meteor/random';
import Confirmation from '/imports/tools/client/confirmation/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/tools/client/accordionToggler/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/templateImport/';
import './accordionView.html';

//console.log("LOAD accordionView.js");

Template.accordionView.helpers({
  viewTemplateName: function(viewCode){
    const view = AppViewsConfig.getView(viewCode);
    if(view)
      return view.template;
  },
  viewContext: function(app, types, dashboards, workflows, viewSettings){
    return {
      app:app,
      types: types,
      dashboards: dashboards,
      workflows: workflows,
      viewSettings: viewSettings,
    };
  },
});

Template.accordionView_options.onCreated(function(){
  // this.dashListPublication = this.subscribe("dash.list", this.data.app._id, 0, 1000,FilterTools.defaultSortFilter); // get 1000 dashboards max
});


Template.accordionView_options.events({
  'click .event_addNewView': async function(event, template){ //data
    stopEvent(event, template, this);
    const viewSettings = template.data.view;
    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(()=>{ reactiveContext.set(Template.currentData())});
    await import('/imports/app/client/edition/selectMainView.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    const popup = await Popups.template(Template.selectMainView, {
      data: ()=>{
        const context = reactiveContext.get();
        return {
          app: context.app,
          selectedView: {
            update: function(newView){
              viewSettings.views.push(_.extend({id: "view"+Random.id(), code: "mobile"}, newView)); // default mobile but it should be overridden immediately by newView content
              template.data.update(viewSettings);
              // Meteor.callWithLock("updateSetting", "application", context.app._id, "view", viewSettings, processErrorLoc(52));
              popup.close();
            }
          }
        };
      },
      width: "medium"
    });
  },
});

Template.accordionViewList.onCreated(function(){
  // this.dashListPublication = this.subscribe("dash.list", this.data.app._id, 0, 1000,FilterTools.defaultSortFilter); // get 1000 dashboards max
  this.forceRedraw = new ReactiveVar(true);
  this.tempViewId = Random.id();
});

Template.accordionViewList.helpers({
  oneViewContext: function(context, view, subView){
    return {
      app: context.app,
      parentView: view,
      view: subView,
      updateParent: context.update,
      tempViewId: Template.instance().tempViewId
    }
  },
});

Template.accordionViewList.onRendered(function(){
	const instance = this;
  Meteor.setTimeout(function(){
  	instance.$('.accordionView_' + instance.tempViewId).sortable({
  		items: '.sortableView_' + instance.tempViewId,
  		handle: '.handle_moveField',
  		stop: function (event, ui) {
  			let newPos = -1;
  			// get the dragged html element and the one before
  			const element = ui.item.get(0);
  			const before = ui.item.prev().get(0);
        const oldViews = instance.data.view.views;
        const views = [];
        const view = instance.data.view;

        if(before){
          const previousData = before && Blaze.getData(before) || null;
          newPos = previousData && previousData.view && previousData.view.id && _.findIndex(oldViews, (value, index, array)=>{return value.id == previousData.view.id}) || 0;
        }

        const elementData = Blaze.getData(element);
        const oldPos = _.findIndex(oldViews, (value, index, array)=>{return value.id == elementData.view.id});
        if(newPos <= oldPos) newPos++;

        const viewToMove = oldViews[oldPos];
        // debugger;
        if(newPos != oldPos){
          for (let i = 0; i < oldViews.length; i++) {
            if(i == newPos && newPos < oldPos) views.push(viewToMove);
            if(i != oldPos) views.push(oldViews[i]);
            if(i == newPos && newPos > oldPos) views.push(viewToMove);
          }

          instance.forceRedraw.set(false);
          instance.data.update({id: view.id, code: view.code, views: views});
          Meteor.setTimeout(()=>{
            instance.forceRedraw.toggle(true);
          },100);
        }
  		}
  	});
  },250);
});



Template.accordionViewOptionsOneView.helpers({
  viewName: function(viewCode){
    const view = AppViewsConfig.getView(viewCode)
    if(view)
      return view.name;
  },
  viewOptionData: function(app, parentView, view){
    const templateData = Template.currentData();
    return {
      app: app,
      view: view,
      update: function(viewUpdate){
        for(let i=0; i< parentView.views.length; i++){
          if(parentView.views[i].id == viewUpdate.id){
            parentView.views[i] = _.extend({}, parentView.views[i], viewUpdate);
            templateData.updateParent(parentView);
            break;
          }
        }
      }
    }
  }
});

Template.accordionViewOptionsOneView.events({
  'focus/blur/change/input .event_setViewTitle': throttleInput(function(event, template){
    stopEvent(event, template, this);
    const parentView = template.data.parentView;
    const view = template.data.view;

    const viewSettings = {code: parentView.code, views: []};
    for(let i=0; i< parentView.views.length; i++){
      if(parentView.views[i].id == view.id){
        view.title = event.target.value || "";
        viewSettings.views.push(view);
      }else{
        viewSettings.views.push(parentView.views[i]);
      }
    }
    template.data.updateParent(viewSettings);
  }, {focus: lockField, blur: unlockField}),
  'click .event_removeView': function(event, template){
    stopEvent(event, template, this);
    const parentView = template.data.parentView;
    const view = template.data.view;
    new Confirmation({
      message: Locale.translate('app_view_puzzle_remove'),
      title: Locale.translate('app_view_puzzle_remove_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false, // whether the button should be green or red
    }, function (result) {
      if (result){
        const viewSettings = {code: parentView.code, views: []};
        for(let i=0; i< parentView.views.length; i++){
          if(parentView.views[i].id != view.id){
            viewSettings.views.push(parentView.views[i]);
          }
        }
        template.data.updateParent(viewSettings);
        // Meteor.callWithLock("updateSetting", "application", template.data.app._id, "view", viewSettings, processErrorLoc(54));
      }
    });

  }
});
