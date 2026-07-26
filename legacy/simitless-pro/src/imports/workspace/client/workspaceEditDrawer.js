import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import '/imports/workspace/client/utils/editworkspace.js';
import './workspaceEditDrawer.html';

//console.log("LOAD workspaceEditDrawer.js");

Template.workspaceEditDrawer.helpers({
  routeParameters: function(){
    const editSettings = Router.getQueryParam("edit");
    if(editSettings){
      const wsUrlId = Router.getParam("wsUrlId");
      if(wsUrlId){
        const workspace = Workspaces.findFromUrlId(wsUrlId);
        if(workspace){
          if(editSettings == "workspace"){
            return {		workspace,	tab: "edit"};
          }else if(editSettings.startsWith("workspace.")){
            const [key, tab] = editSettings.split(".");
            if(!!~["edit", "plan", "selling", "users"].indexOf(tab)){
              return {  workspace,	tab};
            }else{
              return {  workspace,	tab: "edit"};
            }
          }else{
            return {		workspace,	tab: "edit"}; // default is app main tab edition
          }
        }
      }
    }
  },
});

Template.workspaceEditDrawer.onRendered(function(){
  this.$('.slide-panel').addClass('slide-in');
  // this.$('.slide-panel-overlay').addClass('slide-in');
});

Template.workspaceEditDrawer.events({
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
