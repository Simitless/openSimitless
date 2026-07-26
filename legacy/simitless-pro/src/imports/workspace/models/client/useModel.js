import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { createOrReturnAppAsync } from '/imports/workspace/models/client/createOrReturnAppAsync.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { Tours } from '/imports/app/tools/client/tours/';
import { Accounts } from '/imports/security/accounts/client/enhancedAccounts.js';
import rwindow from '/imports/tools/client/rwindow.js';


export async function useModel(destination = {}, model){
  const app = await createOrReturnAppAsync(destination.workspace, destination.app, parseOutHTML(Locale.field(model, 'name', model)));
  if(app){
    const modelId = model._id; // Router.go just after changes the value of model in some cases (app preview mode)
    Router.go(`/a/${app.urlid}`); // redirect to app main screen (not edit)
    // TODO build with a progress bar and go to address only once it's finished ?

    if(!Accounts.isSignedUp()) Router.setQueryParam({ls: 'sign-up', skp: 1});// TODO make it a blocking event ?

    //copy model (and see your app being built :D)
    Meteor.callWithLock("createAppFromModel", app.orgId, app._id, modelId, async (error, tourData) => {
      if (!processError(error,57)) {
        if(model.icon && model.icon.key){
          const iconURL = model && model.icon && model.icon.url; // access data directly rather than use Applications.appIcon as we don't want the default system icon, just the specific if it exists
          if(iconURL){
            //fetch icon
            const response = await fetch(iconURL); //https://developer.mozilla.org/fr/docs/Learn/JavaScript/Asynchronous/Async_await
            // debugger;
            if (response.ok){
              const blob = await response.blob();
              const file = new File([blob], model.icon.name, {type: blob.type});
              const { uploadFile } = await import ('/imports/tools/uploadZone/client/uploadFile.js');
              await uploadFile(file,
                /*slingshotDirective:*/ "appIcon",
                /*authorizationContext:*/ {appId: app._id, wsId: app.orgId},
                /*compressImage:*/ { quality: 0.5, size: "2500x1600"},
                /*thumbnail:*/ { quality: 0.5, size: "300x300"},
                /*afterUpload*/ // save icon
                (details)=>{
                Meteor.callWithLock("updateAppIcon", app._id, details, processErrorLoc(609));
              }, null /*progressBars*/, null /*processing*/);
            }else{
               console.log(`Fetching app icon, HTTP error : ${response.status}`);
            }

          }
        }

        const showAppTour = {
          id: "app-model-built",
          steps: [
            {
              title: Locale.translate('template_tour_change_title'),
              content: Locale.translate('template_tour_change'),
              target: ".tour_newApp_edit",
              placement: rwindow.screen('lte','small')? 'bottom': 'left',
            },
            {
              title: Locale.translate('template_tour_data_title'),
              content: Locale.translate('template_tour_data'),
              target: ".tour_newApp_data",
              placement: "bottom",
            },
          ]
        }

        tourData.forEach((stepData)=>{
          const desc = Locale.field(stepData, 'desc', app);
          if(desc && !_.isEmpty(desc)){
            showAppTour.steps.push({
              title: Locale.field(stepData, 'name', app),
              content: desc,
              target: "#typelistinglink_"+stepData._id,
              placement: 'bottom',
            });
          }
        });

        showAppTour.steps.push({
          title: Locale.translate('template_tour_people_title'),
          content: Locale.translate('template_tour_people'),
          target: ".tour_newApp_edit",
          placement: rwindow.screen('lte','small')? 'bottom': 'left',
        });

        // display instructions on how to go edit it
        Meteor.setTimeout(()=> {
          SimLog.timeout(19);
          Tours.start(showAppTour);
        },2000);
      }
    });
  }
}
