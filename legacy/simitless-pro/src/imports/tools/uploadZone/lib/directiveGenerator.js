import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Quotas } from '/imports/tools/quotas/';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';

//console.log("LOAD directiveGenerator.js");

export const authorizers = {};

// this is an approximative validation that won't prevent going over as the possible thumbnails are not taken into account here.
// However, their size will be limited and it's considered an acceptable margin of error
function canAddFileWorkspaceQuota(wsId, file){
  const ws = Workspaces.findOne(wsId, {fields: {billing: 1}});
  const overquota = ((Meteor.isClient && ws && ws.billing) || Meteor.isServer)? ((ws.billing.fileUsage + parseInt(file.size)) > Quotas.filesQuotas(ws.billing)) : false ;
  if(Meteor.isClient){
    if(!(ws && ws.billing)){
      console.error("The billing information are not available on the client for now.", ws, wsId);
      Meteor.call("logError", "The billing information are not available on the client when trying to upload a file.", {ws: ws, logHistory: Meteor.isClient && JSON.stringify(console.logHistory) || undefined});
    }
    if(overquota){
      import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
        toastr.warning(Locale.translate('upload_over_quota_toast'), Locale.translate('upload_over_quota_toast_title'));
      });
    }
  }
  return !overquota;
}

export function slingshotGenerateDirective(options) {
  authorizers[options.name] = options.authorize;

  function authorize(file, authorizationContext){
    return (authorizationContext.userId && !authorizationContext.wsId) ||
      (authorizationContext.wsId && canAddFileWorkspaceQuota(authorizationContext.wsId, file)
      && options.authorize(authorizationContext));
  }

  Slingshot.fileRestrictions(options.name, {
    allowedFileTypes: options.allowedFileTypes,
    maxSize: options.maxSize,
    authorize: authorize,
  });

  if (Meteor.isServer) { // TODO externalize outside of shared code (in /server/ folder)
    Slingshot.createDirective(options.name, Slingshot.S3Storage, {//add .TempCredentials
      bucket: Meteor.settings.S3.bucket,
      acl: options.acl,
      region: Meteor.settings.S3.region,                      //disable for tc
      AWSAccessKeyId: Meteor.settings.S3.accessKeyId,         //disable for tc
      AWSSecretAccessKey: Meteor.settings.S3.secretAccessKey, //disable for tc
      authorize,
      key(file, authorizationContext) {
        const cleanFileName = s.truncate(file.name, 50, [truncateString = '']);
        const extension = FileTools.getExtension(file.name);
        return (authorizationContext.userId || authorizationContext.dataId || authorizationContext.typeId || authorizationContext.appId || authorizationContext.wsId) + "/" + options.acl + "/" + options.name + "_" + Math.round(new Date().getTime()/1000) + "_" + cleanFileName + ((s.endsWith(cleanFileName, "." + extension)) ? "" : ("." + extension));
      }
    });
  }
}
