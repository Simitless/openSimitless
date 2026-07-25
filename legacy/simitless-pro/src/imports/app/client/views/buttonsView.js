import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { AppViewsConfig } from '/imports/app/viewsSettings.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Types } from '/imports/database/collections/types.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { LocalPerspectives, SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { Random } from 'meteor/random';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/data/input/client/templates/createDataButton.js';
import rwindow from '/imports/tools/client/rwindow.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/templateImport/';
import './buttonsView.html';
import './buttonsView.css';

// //console.log("LOAD buttonsView.js");

Template.buttonsView.onCreated(function(){
  const template = this;
  this.autorun(function(){
    const context = Template.currentData();
    if(context.viewSettings && context.viewSettings.buttons && context.viewSettings.buttons.length > 0){
      for (let i = 0; i < context.viewSettings.buttons.length; i++) {
        const button = context.viewSettings.buttons[i];
        if(button.searchId && button.searchId.length == 17){
          // console.log("button", button, context.viewSettings);
          template.subscribe('perspectives.item', button.searchId);
        }
      }
    }
  });
});

Template.buttonsView.helpers({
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

Template.buttonsView.events({
  'click .event_loadSearchButton':  function(event, template){
    // stopEvent(event, template, this);
    console.log("event_loadSearchButton", event, template, this);

    const search = _.pick(this.search, 'skip', 'limit', 'sort', 'group', 'filter', 'columns', 'text');
    const newLocalPerspective = {
      appId: this.app._id,
      typeId: this.typeId,
      selectMode: undefined,
      embedded: undefined,
      parentId: undefined,
    };
    const existingSearch = LocalPerspectives.findOne(newLocalPerspective);

    if(existingSearch && existingSearch._id){
      LocalPerspectives.update({_id: existingSearch._id},{ $set: search});
    }else{
      LocalPerspectives.insert(_.extend({}, search, newLocalPerspective));
    }
  }

});


Template.buttonsView_options.onCreated(function(){
  this.forceRedraw = new ReactiveVar(true);
});

Template.buttonsView_options.helpers({
  oneButtonContext: function(context, view, button){
    return {
      app: context.app,
      view: view,
      button: button,
      updateParent: context.update,
    }
  },
});

Template.buttonsView_options.events({
});

Template.buttonsView_options.onRendered(function(){
	const instance = this;
	instance.$('.buttonsView_' + instance.data.view.id).sortable({
		items: '.sortableButton_' + instance.data.view.id,
		handle: '.handle_moveField',
		stop: function (event, ui) {
			let newPos = -1;
			// get the dragged html element and the one before
			const element = ui.item.get(0);
			const before = ui.item.prev().get(0);
      const oldButtons = instance.data.view.buttons;
      const buttons = [];
      const view = instance.data.view;

      if(before) {
        const previousData = before && Blaze.getData(before) || null;
        newPos = previousData && previousData.button && previousData.button.id && _.findIndex(oldButtons, (value, index, array)=>{return value.id == previousData.button.id}) || 0;
      }

      const elementData = Blaze.getData(element);
      const oldPos = _.findIndex(oldButtons, (value, index, array)=>{return value.id == elementData.button.id});
      if(newPos <= oldPos) newPos++;

      const buttonToMove = oldButtons[oldPos];
      // debugger;
      if(newPos != oldPos){
        for (let i = 0; i < oldButtons.length; i++) {
          if(i == newPos && newPos < oldPos) buttons.push(buttonToMove);
          if(i != oldPos) buttons.push(oldButtons[i]);
          if(i == newPos && newPos > oldPos) buttons.push(buttonToMove);
        }

        instance.forceRedraw.set(false);
        instance.data.update({id: view.id, code: view.code, buttons: buttons});
        Meteor.setTimeout(()=>{
          instance.forceRedraw.toggle(true);
        },100);
      }
		}
	});
});

Template.buttonsViewOptionsOneView.helpers({
});

Template.buttonsViewOptionsOneView.events({
  // 'change .event_setViewWidth': function(event, template){
  //   stopEvent(event, template, this);
  //   const parentView = template.data.parentView;
  //   const view = template.data.view;
  //
  //   const viewSettings = {code: parentView.code, views: []};
  //   for(let i=0; i< parentView.views.length; i++){
  //     if(parentView.views[i].id == view.id){
  //       view.width = parseInt(event.target.value) || null;
  //       if(!view.width) delete view.width; // remove field if no value // Should not happen here as there is always a value in select input element
  //       viewSettings.views.push(view);
  //     }else{
  //       viewSettings.views.push(parentView.views[i]);
  //     }
  //   }
  //   console.log("resultat", viewSettings);
  //   template.data.updateParent(viewSettings);
  // },
  'click .event_removeButton': function(event, template){
    stopEvent(event, template, this);
    const view = template.data.view;
    const button = template.data.button;
    new Confirmation({
      message: Locale.translate('app_view_buttons_remove'),
      title: Locale.translate('app_view_buttons_remove_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false, // whether the button should be green or red
    }, function (result) {
      if (result){
        const viewSettings = {id: view.id, code: view.code, buttons: []};
        for(let i=0; i< view.buttons.length; i++){
          if(view.buttons[i].id != button.id){
            viewSettings.buttons.push(view.buttons[i]);
          }
        }
        template.data.updateParent(viewSettings);
        // Meteor.callWithLock("updateSetting", "application", template.data.app._id, "view", viewSettings, processErrorLoc(54));
      }
    });

  }
});

Template.buttonsView_add.onCreated(function(){
  const template = this;
  template.selectedType = new ReactiveVar(template.data.app.datatypes[0]);
  template.selectedSearch = new ReactiveVar();
  template.selectedRecord = new ReactiveVar();

  template.autorun(()=>{
    const typeId = template.selectedType.get();
    if(typeId && typeId.length == 17)
      template.searchSubscription = template.subscribe("perspectives.public", typeId, null);
  });

  template.autorun(()=>{
    if(template.selectedType.get() && template.selectedRecord.get()){
      // template.dataSubscription = template.subscribe('data.display', template.selectedType.get(), template.selectedRecord.get());
      template.dataSubscription = Data.mutualizedDisplayValueSubscription.subscribe(template, template.selectedType.get(), template.selectedRecord.get());
    }
  });
});

Template.buttonsView_add.events({
  'change .event_selectButtonType': function(event, template){
    stopEvent(event, template, this);
    template.selectedType.set(event.target.value || null);
  },
  'change .event_selectButtonSearch': function(event, template){
    stopEvent(event, template, this);
    template.selectedSearch.set(event.target.value || null);
  },
  'click .event_selectButtonRecord': async function(event, template){
    stopEvent(event, template, this);
    const { selectRecords } = await import('/imports/tools/client/selectRecords.js');
    // reactivatebutton(button, prevButtonContent);
    const settings = {
      appId: template.data.app._id,
      typeId: template.selectedType.get(),
      // selected: template.selectedRecord.get(),
      message: '<i class="fas fa-info-circle fa-lg"></i> '+Locale.translate('app_view_data_record_tooltip')
    };
    console.log("selectButtonRecord", settings);
    const newDataId = await selectRecords(settings,{stepped: true}) || null;
    template.selectedRecord.set(newDataId);
  },
  'submit .event_addNewButton': function(event, template){
    stopEvent(event, template, this);
    const newButton = {
      id: "btn"+Random.id(),
      typeId: template.selectedType.get()
    };
    const searchId = template.selectedSearch.get();
    if(searchId && (searchId.length == 17)) newButton.searchId = searchId;
    else if(searchId && searchId == 'create') newButton.action = searchId;
    else if(searchId && searchId == 'record'){
      const recordId = template.selectedRecord.get();
      if(recordId) newButton.recordId = recordId;
    }

    const viewSettings = template.data.view;
    if(!viewSettings.buttons) viewSettings.buttons = [];
    viewSettings.buttons.push(newButton);
    template.data.update(viewSettings);
  }
});
