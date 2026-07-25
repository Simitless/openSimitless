import { Meteor } from 'meteor/meteor';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { slingshotGenerateDirective } from '/imports/tools/uploadZone/lib/directiveGenerator.js';

//console.log("LOAD appScreenshotSlingsoh.js");


slingshotGenerateDirective({
  name: "appScreenshot",
  allowedFileTypes: FileTools.formats.images,
  maxSize: FileTools.fileSizes.icon,
  acl: "public-read",
  authorize(authorizationContext){
    // SystemRoles.isInSystemRole(this.userId, 'simitless-datamodels')
    return SystemRoles.hasRight('edit', 'app', authorizationContext.appId, Meteor.user(), 235);
  }
});
