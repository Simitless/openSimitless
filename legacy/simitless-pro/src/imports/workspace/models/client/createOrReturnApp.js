import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker'
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Locale } from '/imports/locales/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';

//console.log("LOAD createOrReturnApp.js");

export function createOrReturnApp(workspace, app, nameSuggestion, callback){
  console.log("createOrReturnApp", {workspace, app, nameSuggestion});
  if(app){
    callback(app);
  }else{
    Locale.addSource('workspace').then(async ()=>{
      if(workspace){
        const { bootbox } = await import('/imports/tools/client/bootbox.js');
        bootbox.prompt({
          // size: 'small',
          value: nameSuggestion,
          title: '<i class="fas fa-th-large fa-fw"></i> '+Locale.translate('ws_give_app_name')+((nameSuggestion)? Locale.translate('ws_use_suggested_name'): ""),
          placeholder: Locale.translate('ws_app_name_placeholder'),
          backdrop: undefined,
          // NOT A VALID OPTION
          // locale: {
          //   OK: Locale.translate('ws_create_app'),
          //   CONFIRM: Locale.translate('ws_create_app'),
          //   CANCEL: Locale.translate('cancel'),
          // },
          callback: (appName) => {
            if (appName) {
              Meteor.callWithLock("createApplication", appName, workspace._id , function (error, app) {
                if (!processError(error,374) && app) { callback({orgId: workspace._id, _id: app._id, urlid: app.urlid});} else callback();
              });
            } else callback();
          }
        });
      }else{
        if(SystemRoles.isBanned(Meteor.user())){
          const {default: toastr} = await import('/imports/tools/client/toastr.js');
          toastr.warning(Locale.translate('ws_cannot_create_workspace'));
          return;
        }else{
          if(!nameSuggestion || _.isEmpty(nameSuggestion)){
            // new version, CREATE WORKSPACE WITH A BLANK NAME
            const { bootbox } = await import('/imports/tools/client/bootbox.js');
            bootbox.prompt({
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
              callback: (appName) => {
                if (appName) {
                  Meteor.callWithLock("createWorkspace", null, Locale.getLanguage(), function (error, wsUrlid) {
                    if (!processError(error,375) && wsUrlid) {
                      Tracker.autorun((computation)=>{ // wait for workspace to be properly created
                        const workspace = Workspaces.findFromUrlId(wsUrlid);
                        if(workspace && SystemRoles.hasRight('create', 'app', workspace._id, Meteor.user(), 378)){
                          computation.stop();
                          Meteor.callWithLock("createApplication", appName, workspace._id, function (error, app) {
                            if(!processError(error,376) && app){
                              callback({orgId: workspace._id, _id: app._id, urlid: app.urlid});
                            }else{
                              callback();
                            }
                          });
                        }
                      });
                    } else callback()
                  });
                } else callback();
              }
            });
          }else{ //TODO avoid copy/paste code, rework architecture of this function
            // when there is a name suggestion, just use it rather than ask again for confirmation
            Meteor.callWithLock("createWorkspace", null, Locale.getLanguage(), function (error, wsUrlid) {
              if (!processError(error,375) && wsUrlid) {
                Tracker.autorun((computation)=>{ // wait for workspace to be properly created
                  const workspace = Workspaces.findFromUrlId(wsUrlid);
                  if(workspace && SystemRoles.hasRight('create', 'app', workspace._id, Meteor.user(), 376)){
                    computation.stop();
                    Meteor.callWithLock("createApplication", nameSuggestion, workspace._id , function (error, app) {
                      if(!processError(error,376) && app){
                        callback({orgId: workspace._id, _id: app._id, urlid: app.urlid});
                      }else{
                        callback();
                      }
                    });
                  }
                });
              } else callback()
            });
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
        }
      }
    });
  }
}
