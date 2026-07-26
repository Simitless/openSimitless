import { Meteor } from 'meteor/meteor';
import { SystemRoles } from '/imports/security/systemRoles.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { slingshotGenerateDirective } from '/imports/tools/uploadZone/lib/directiveGenerator.js';

//console.log("LOAD workspaceIconSlingshot.js");

slingshotGenerateDirective({
  name: "workspaceIcon",
  allowedFileTypes: FileTools.formats.images,
  maxSize: FileTools.fileSizes.icon,
  acl: "public-read",
  authorize(authorizationContext) {
    return SystemRoles.hasRight('edit', 'org', authorizationContext.wsId, Meteor.user(), 251);
  }
});
