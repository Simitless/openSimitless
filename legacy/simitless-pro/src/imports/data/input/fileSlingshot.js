import { Meteor } from 'meteor/meteor';
import { SystemRoles } from '/imports/security/systemRoles.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { slingshotGenerateDirective } from '/imports/tools/uploadZone/lib/directiveGenerator.js';

//console.log("LOAD fileSlingshot.js");

function authorize(authorizationContext){
  if(authorizationContext.typeId){
    return (authorizationContext.dataId &&
        SystemRoles.hasRight('edit', 'data', {
          _id: authorizationContext.dataId,
          typeId: authorizationContext.typeId
        }, Meteor.user(), 238)
      || SystemRoles.hasRight('edit', 'data', authorizationContext.typeId, Meteor.user(), 239));
  }else return false;
}


slingshotGenerateDirective({
  name: "data",
  allowedFileTypes: null, // all files allowed
  maxSize: FileTools.fileSizes.file,
  acl: "private",
  authorize
});

slingshotGenerateDirective({
  name: "data_image",
  allowedFileTypes: FileTools.formats.images,
  maxSize: FileTools.fileSizes.file,
  acl: "private",
  authorize
});

slingshotGenerateDirective({
  name: "data_audio",
  allowedFileTypes: FileTools.formats.audio,
  maxSize: FileTools.fileSizes.file,
  acl: "private",
  authorize
});

slingshotGenerateDirective({
  name: "data_video",
  allowedFileTypes: FileTools.formats.video,
  maxSize: FileTools.fileSizes.file,
  acl: "private",
  authorize
});
