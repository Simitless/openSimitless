import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Locale } from '/imports/locales/';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { Popups } from '/imports/tools/client/popups/';
import './selectWorkspace.js';

// console.log("LOAD createOrReturnAppAsync.js");

export async function selectOrCreateWorkspaceAsync() {
  await Locale.addSource('workspace');
  if (SystemRoles.isBanned(Meteor.user())) {
    const { default: toastr } = await import('/imports/tools/client/toastr.js');
    toastr.warning(Locale.translate('ws_cannot_create_workspace'));
    return;
  }

  try {
    const existingWorkspaces = Workspaces.getForUser();
    if (existingWorkspaces && existingWorkspaces.length > 0) {
      return await selectWorkspace(existingWorkspaces);
    }
    return await Meteor.callWithLockAsync('createWorkspace', null, Locale.getLanguage());
  } catch (error) {
    processError(error, 676);
  }
}

function selectWorkspace(workspaces) {
  return new Promise(async function(resolve, reject) {
    let isSet = false;
    // import('/imports/app/client/edition/selectWorkspace.js').then(()=>{
    const popup = await Popups.template(Template.selectWorkspace, {
      data: {
        workspaces,
        selectedWorkspace(workspaceId) {
          isSet = true;
          if (workspaceId) {
            resolve(workspaceId);
          } else {
            reject();
          }
          popup.close();
        },
      },
      width: 'small',
      close: () => {
        if (!isSet) reject();
      },
    });
    // });
  });
}
