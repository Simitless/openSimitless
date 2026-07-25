import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import AWS from './AWSsetup.js';


Meteor.startup(function(){
  const s3 = new AWS.S3({signatureVersion: 'v4'});
  const syncSignedUrl = Meteor.wrapAsync(s3.getSignedUrl, s3);

  Meteor.methods({
    getSignedUrl: function(docKey) {
      SimLog.path({docKey});
      check(docKey, String);
      //TODO additional credential checks? app access? data access? (users currently need to have access to the app to be able to have the key to then request signed url, this may suffice)
      const result = syncSignedUrl("getObject",{
        Bucket: Meteor.settings.S3.bucket,
        Key: docKey,
        Expires: 1800
      });

      return result;
    }
  });
});
