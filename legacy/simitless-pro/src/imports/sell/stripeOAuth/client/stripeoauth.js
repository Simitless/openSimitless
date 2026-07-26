import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/security/client/checklogged.js';
import '/imports/components/client/spinner.js';
import './stripeoauth.html';

//console.log("LOAD stripeoauth.js");

Template.stripeoauth.onCreated(function(){
	this.autorun(()=>{
		const state = Router.getQueryParam("state");
		if(state)
			this.subscription = this.subscribe("workspace.view", state);
	});
});


Template.stripeoauth.helpers({
  loadContext: function() {
		const error_description = Router.getQueryParam("error_description");
		const code = Router.getQueryParam("code");
		const scope = Router.getQueryParam("scope");
		const state = Router.getQueryParam("state");

    if(!error_description && code && scope && state){
      return {
        code: code,
        scope: scope,
        orgId: state,
      };
    }else if(error_description){
      return {error: error_description, orgId: state}
    }
  },
  isConnecting: function(wsId, code){
    const ws = Workspaces.findOne({_id: wsId});
    return ws.seller && ws.seller.code && (ws.seller.code != code);
  },
});


Template.stripeoauth.onRendered( function(){
	const error_description = Router.getQueryParam("error_description");
	const code = Router.getQueryParam("code");
	const scope = Router.getQueryParam("scope");
	const state = Router.getQueryParam("state");

  if(!error_description && code && scope && state){
    Meteor.call("stripeHandshake", code, scope, state, processErrorLoc(280));
    //TODO declare autorun instead of just one check on timeout
    Meteor.setTimeout(function(){
      const ws = Workspaces.findOne({_id: state});
      SimLog.stripe("closeTimeoutSuccess", error_description, code, scope, state, ws);
      if(ws && ws.urlid){
        SimLog.timeout(26);
        Router.go("/w/"+ws.urlid+"/?edit=workspace.selling");
      }
    }, 7000);
  }else{
    toasr.error(error_description);
    Meteor.setTimeout(function(){
      const ws = Workspaces.findOne({_id: state});
      SimLog.stripe("closeTimeoutFail", error_description, code, scope, state, ws);
      if(ws && ws.urlid){
        SimLog.timeout(27);
        Router.go("/w/"+ws.urlid+"/?edit=workspace.selling");
      }
    }, 7000);
  }
});
