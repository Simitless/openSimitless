import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import throwError from '/imports/tools/throwError.js';
import AWS from './AWSsetup.js';
import {check, Match} from '/imports/security/extendCheck.js';

export const FileToolsServer = {  // import { FileToolsServer } from '/imports/tools/uploadZone/server/fileTools.js';
  // wsId is the workspace Id or "user" in for avatar removal as they are outside of workspaces
  removeS3Document: function(wsId, fileDetails) {
    SimLog.path({wsId, fileDetails});
    check(wsId, Match.OneOf(Match.DocumentId, "user"));
    check(fileDetails, Object);

    if(fileDetails.url.startsWith(Meteor.settings.S3.url)){ // protect from removing files between environments (export/import of files)
      //get file size first
      if(wsId != "user"){
        FileTools.updateFileQuotaUse(null, null, wsId, -1*((fileDetails.size)? parseInt(fileDetails.size): 0));
      }

      //delete file
      const s3 = new AWS.S3({signatureVersion: 'v4'});
      const syncDelete = Meteor.wrapAsync(s3.deleteObject, s3);
      let result = syncDelete({
        Bucket: Meteor.settings.S3.bucket,
        Key: fileDetails.url.replace(Meteor.settings.S3.url, ''),
      });

      if(fileDetails.tn && fileDetails.tn.length>0){
        fileDetails.tn.forEach((tn)=>{
          result = result && FileToolsServer.removeS3Document(wsId, tn);
        });
      }
      return result;
    }else{
      if(Meteor.isDevelopment){
        console.error("error 5152, file is not from this environment (prod/dev...) ... ignoring in development environment ...", {file_name: fileDetails.name});
      }else{
        throwError(5152, {file_name: fileDetails.name})
      }
    }
  }
};
