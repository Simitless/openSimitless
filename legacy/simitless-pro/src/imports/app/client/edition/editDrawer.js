import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import '/imports/data/input/client/tools/preventTemplateReuse.js';
import '/imports/app/client/edition/appeditaccess.js';
import '/imports/app/client/edition/appType.js';
import '/imports/app/client/edition/editApp.js';
import '/imports/workspace/client/utils/editworkspace.js';
import './editDrawer.html';

//console.log("LOAD editDrawer.js");

Template.editDrawer.helpers({
  routeParameters: function(){
    const editSettings = Router.getQueryParam("edit");
    if(editSettings){
      const appUrlId = Router.getParam("appUrlId");
      if(appUrlId){
        const app = Applications.findFromUrlId(appUrlId);
        if(app){
          if(editSettings == "app"){
            return {		app: app,	tab: "main",  hash: 'a'+app._id+'_main'};
          }else if(editSettings == "users"){
            return {		app: app,	tab: "users",  hash: 'a'+app._id+'_users'};
          }else if(editSettings == "type"){
            if(app.datatypes && app.datatypes.length >0){
              const type = Types.findOne({$or: [{ _id: {$in: app.datatypes}, order: 0 }, { _id: app.datatypes[0] }]});
              return {	app: app,	tab: "type",	type: type,  hash: 'a'+app._id+'_type_'+type._id};
            }else{
              return {	app: app,	tab: "type", hash: 'a'+app._id+'_type'};
            }
            return {    app: app,	tab: "type", hash: 'a'+app._id+'_type'};
          }else if(editSettings.startsWith("type.")){
            const [key, typeId, section] = editSettings.split(".");
            if(typeId && typeId.length == 17){
              if(!!~["users", "formula", "constraints", "transform", "tree", "details", "search"].indexOf(section)){
                return {app: app,	tab: "type", section: section,	type: Types.findOne({ _id: typeId }),   hash: 'a'+app._id+'_type_'+typeId+'_'+section	};
              }else{
                return {app: app,	tab: "type", type: Types.findOne({ _id: typeId }),   hash: 'a'+app._id+'_type_'+typeId};
              }
            }else{
              if(app.datatypes && app.datatypes.length >0){
                const type = Types.findOne({$or: [{ _id: {$in: app.datatypes}, order: 0 }, { _id: app.datatypes[0] }]});
                return {	app: app,	tab: "type", type: type,  hash: 'a'+app._id+'_type_'+type._id		};
              }else{
                return {	app: app,	tab: "type", hash: 'a'+app._id+'_type'		};
              }
            }
          }else{
            return {		app: app,	tab: "main",  hash: 'a'+app._id+'_main'}; // default is app main tab edition
          }
        }
      }else{
        const wsUrlId = Router.getParam("wsUrlId");
        if(wsUrlId){
          const ws = Workspaces.findFromUrlId(wsUrlId);
          if(ws){
            if(editSettings == "workspace"){
              return {		workspace: ws,	tab: "edit",  hash: 'w_'+ws._id+'_edit'};
            }else if(editSettings.startsWith("workspace.")){
              const [key, tab] = editSettings.split(".");
              if(!!~["edit", "plan", "selling", "users"].indexOf(tab)){
                return {  workspace: ws,	tab: tab,  hash: 'w_'+ws._id+'_'+tab};
              }else{
                return {  workspace: ws,	tab: tab,  hash: 'w_'+ws._id+'_'+tab};
              }
            }else{
              return {		workspace: ws,	tab: "edit",  hash: 'w_'+ws._id+'_edit'}; // default is app main tab edition
            }
          }
        }

      }
    }
  },
});

Template.editDrawer.onRendered(function () {
  this.$('.slide-panel').addClass('slide-in');
  // this.$('.slide-panel-overlay').addClass('slide-in');
});

Template.editDrawer.events({
  'click .event_dismissEditDrawer': function(event, template){
    stopEvent(event, template, this);
    template.$('.slide-in').removeClass('slide-in');
    Meteor.setTimeout(()=>{
      Router.setQueryParam({edit: null});
    }, 150);
  },
  'click .event_expandEditDrawer': function(event, template){
    stopEvent(event, template, this);
    if(template.expanded){
      template.$('.slide-panel-fullscreen').removeClass('slide-panel-fullscreen');
      template.$('.event_expandEditDrawer').removeClass('active');
      template.expanded = false;
    }else{
      template.$('.slide-panel').addClass('slide-panel-fullscreen');
      template.$('.event_expandEditDrawer').addClass('active');
      template.expanded = true;
    }
  }
});

// import slidePanel from '/imports/tools/client/slidePanel/';
// Template.editDrawer.rendered = function() {
//   slidePanel.onClose(function closeEdit() {
//     console.log("slidePanel.onClose");
//     // if(slidePanel._template.get() != "editDrawer"){
//       // console.log("editDrawer closed");
//       // remove from URL
//       Router.setQueryParam({edit: null});
//
//       // remove this function from future executions to avoid function reposityor / memory leak
//       slidePanel._onClose = _.without(slidePanel._onClose, _.findWhere(slidePanel._onClose, {
//         name: "closeEdit",
//       }));
//     // }
//   });
// }
