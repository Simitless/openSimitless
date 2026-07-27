import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Locale } from '/imports/locales/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { awaitUntilResult } from '/imports/tools/client/awaitUntilResult.js';
import { selectOrCreateWorkspaceAsync } from '/imports/workspace/models/client/selectOrCreateWorkspaceAsync.js';

// console.log("LOAD createOrReturnAppAsync.js");

export async function createOrReturnAppAsync(workspace, app, nameSuggestion){
  console.log("createOrReturnAppAsync", {workspace, app, nameSuggestion});
  if(app){
    return app;
  }else{
    await Locale.addSource('workspace');
    if(!workspace && SystemRoles.isBanned(Meteor.user())){
      const {default: toastr} = await import('/imports/tools/client/toastr.js');
      toastr.warning(Locale.translate('ws_cannot_create_workspace'));
      return;
    }else{
      // CREATE WORKSPACE WITH A BLANK NAME instead of series of questions that confuse users
      // when there is a name suggestion for apps, just use it rather than ask again for confirmation
      try{
        const wsUrlid = (workspace && workspace.urlid) || await selectOrCreateWorkspaceAsync()
        console.log("wsURLID", wsUrlid);
        if (!wsUrlid) return;
  
        const appName = (!nameSuggestion || _.isEmpty(nameSuggestion)) && await ((await import('/imports/tools/client/bootbox.js')).bootbox).asyncPrompt({
          // size: 'small',
          title: '<i class="fas fa-th-large fa-fw"></i> '+Locale.translate('ws_give_app_name')+((nameSuggestion)? Locale.translate('ws_use_suggested_name'): ""),
          placeholder: Locale.translate('ws_app_name_placeholder'),
          backdrop: undefined,
          // NOT A VALID OPTION
          // locale: {
          //   OK: Locale.translate('ws_create_app'),
          //   CONFIRM: Locale.translate('ws_create_app'),
          //   CANCEL: Locale.translate('cancel'),
          // },
        }) || nameSuggestion;
        if (appName) {
          try{
            const selectedWorkspace = workspace || await awaitUntilResult(()=>{ // wait for workspace to be properly created
              const workspace = Workspaces.findFromUrlId(wsUrlid);
              return workspace && SystemRoles.hasRight('create', 'app', workspace._id, Meteor.user(), 378) && workspace; // if has rights, return workspace
            });
  
            try{
              const app = await Meteor.callWithLockAsync("createApplication", appName, selectedWorkspace._id);
              if(app){
                return {orgId: selectedWorkspace._id, _id: app._id, urlid: app.urlid};
              }
            }catch(error){
              processError(error,376);
            }
          }catch(error){
            processError(error,375);
          }
        }
      }catch(error){
        if(error.cancellation !== true){
          processError(error,675);
        }
      }
    }
  }
}
// previous version, ASKED FOR NAME FOR WORKSPACE
// bootbox.prompt({
  //   size: 'small',
  //   title: '<i class="fas fa-archive fa-fw"></i> '+Locale.translate('ws_create_workspace'),
  //   backdrop: undefined,
  //   callback: (wsName) => {
    //     if (wsName) {
      //       bootbox.prompt({
        //         size: 'small',
        //         value: nameSuggestion,
        //         title: '<i class="fas fa-th-large fa-fw"></i> '+Locale.translate('ws_give_app_name')+((nameSuggestion)? Locale.translate('ws_use_suggested_name'): ""),
        //         placeholder: Locale.translate('ws_app_name_placeholder'),
        //         backdrop: undefined,
        //         callback: (appName) => {
          //           if (appName) {
            //             Meteor.call("createWorkspace", wsName, Locale.getLanguage(), function (error, wsUrlid) {
              //               if (!processError(error,375) && wsUrlid) {
                //                 Tracker.autorun((computation)=>{ // wait for workspace to be properly created
                  //                   const workspace = Workspaces.findFromUrlId(wsUrlid);
                  //                   if(workspace && SystemRoles.hasRight('create', 'app', workspace._id, Meteor.user(), 377)){
                    //                     computation.stop();
                    //                     Meteor.call("createApplication", appName, workspace._id , function (error, app) {
                      //                       if(!processError(error,376) && app){
                        //                         callback({orgId: workspace._id, _id: app._id, urlid: app.urlid});
                        //                       }else{
                          //                         callback();
                          //                       }
                          //                     });
                          //                   }
                          //                 });
                          //               } else callback()
                          //             });
                          //           } else callback();
                          //         }
                          //       });
                          //     } else callback();
                          //   }
                          // });
