import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';

// import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
export function goToEditRecord({app, type, dataId, mode, tab}){
  if(!_.isEmpty(app) && !_.isEmpty(type) && !_.isEmpty(dataId)){
    if(type && type.openScreen == 'full'){
      Router.go(`/a/${app.urlid}/type/${type._id}/data/${dataId}${tab?'?tab='+tab:''}`);
    }else{
      Router.setQueryParam({
        type: type && type._id || null,
        data: dataId,
        mode: mode,
        tab: tab,
      });
    }
  }
}

// import { goToEditRecord, closeEditRecord } from '/imports/tools/client/dataEditNavigate.js';
export function closeEditRecord(){
  Router.setQueryParam({
    type: null,
    data: null,
    mode: null,
    tab: null,
  });
}

Template.registerHelper("isAllowedFullScreen", function (type, hash) {
  // if(!type) console.log("isALLOWED FULL SCREEN", type, hash, new Error());
  return type && type.openScreen != 'popup';
});

Template.registerHelper("isAllowedPopup", function (type, hash) {
  // if(!type) console.log("isALLOWED FULL SCREEN", type, hash, new Error());
  return type && type.openScreen != 'full';
});
