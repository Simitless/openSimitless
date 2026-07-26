import AWS from 'aws-sdk';

Meteor.startup(function(){
  if(!Meteor.settings.S3) throw new Meteor.Error("AWS settings missing");
  AWS.config.update({
    accessKeyId: Meteor.settings.S3.accessKeyId,
    secretAccessKey: Meteor.settings.S3.secretAccessKey,
    region: Meteor.settings.S3.region,
  });
});

// pass on the AWS object after config
export default AWS;
