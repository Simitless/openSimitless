import { Meteor } from 'meteor/meteor';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { slingshotGenerateDirective } from '/imports/tools/uploadZone/lib/directiveGenerator.js';

slingshotGenerateDirective({
  name: "avatar",
  allowedFileTypes: FileTools.formats.images,
  maxSize: FileTools.fileSizes.profileAvatar,
  acl: "public-read",
  authorize(authorizationContext) {
    return Meteor.userId() == authorizationContext.userId;
  }
});
