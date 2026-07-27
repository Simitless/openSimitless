import { Meteor } from 'meteor/meteor';
import { BrowserPolicy } from 'meteor/browser-policy';


// TODO migrate to using helmet
// https://www.npmjs.com/package/helmet-csp
// https://guide.meteor.com/security.html#helmet
//
// also check on Cordova integration
// https://guide.meteor.com/cordova


Meteor.startup(function(){
  //TODO task #369 - https://meteorhacks.com/xss-and-meteor
  // BrowserPolicy.content.disallowInlineScripts(); // TODO fix, if enabled error with twitter and facebook -> twitter and facebook not used anymore
  BrowserPolicy.content.disallowEval();
  BrowserPolicy.content.allowEval();
  BrowserPolicy.content.allowInlineStyles();
  // BrowserPolicy.framing.disallow();
  BrowserPolicy.framing.allowAll();

  BrowserPolicy.content.disallowObject();

  // BrowserPolicy.content.allowFrameAncestorsOrigin("*.simitless.com");
  // BrowserPolicy.content.allowFrameAncestorsOrigin("*.simitless.fr");
  // BrowserPolicy.content.allowFrameAncestorsOrigin("*.simitless.org");

  BrowserPolicy.content.allowSameOriginForAll(); //"*.simitless.com" / localhost
  // if(Meteor.isDevelopment)
  BrowserPolicy.content.allowOriginForAll("localhost");
  BrowserPolicy.content.allowOriginForAll("simitless.com");
  BrowserPolicy.content.allowOriginForAll("*.simitless.com");
  BrowserPolicy.content.allowOriginForAll("*.simitless.net");
  BrowserPolicy.content.allowOriginForAll("*.simitless.fr");

  BrowserPolicy.content.allowOriginForAll("ajax.cloudflare.com"); // may open too big of a hole but what is the alternative to benefit from cloudflare accelerations?
  BrowserPolicy.content.allowOriginForAll("amp.cloudflare.com");

  // BrowserPolicy.content.allowOriginForAll("cloud.n1ed.com");

  // BrowserPolicy.content.allowOriginForAll("*.bootstrapcdn.com");

  BrowserPolicy.content.allowOriginForAll("*.twitter.com");
  BrowserPolicy.content.allowOriginForAll("*.stripe.com");
  BrowserPolicy.content.allowOriginForAll("*.facebook.com");
  BrowserPolicy.content.allowOriginForAll("*.facebook.net"); //connect.facebook.net
  BrowserPolicy.content.allowOriginForAll("*.googleapis.com"); //ajax.googleapis.com

  BrowserPolicy.content.allowOriginForAll("sentry.io"); // logs management and error analysis



  //geographical data
  // BrowserPolicy.content.allowImageOrigin("*.tile.thunderforest.com")
  BrowserPolicy.content.allowOriginForAll("*.opencagedata.com");

  BrowserPolicy.content.allowOriginForAll('geolocation-db.com');

  //CDNs
  BrowserPolicy.content.allowOriginForAll("cdn.jsdelivr.net"); // emoticons for chat system
  BrowserPolicy.content.allowOriginForAll("code.jquery.com");
  BrowserPolicy.content.allowOriginForAll("cdnjs.cloudflare.com");

  BrowserPolicy.content.allowOriginForAll("*.tawk.to"); // chat system
  BrowserPolicy.content.allowOriginForAll("*.hotjar.com"); // activity recording


  BrowserPolicy.content.allowImageOrigin("*.gravatar.com");
  BrowserPolicy.content.allowImageOrigin("*.wp.com");
  BrowserPolicy.content.allowImageOrigin("*.amazonaws.com");
  BrowserPolicy.content.allowImageOrigin("commons.wikimedia.org");
  BrowserPolicy.content.allowImageOrigin("*.fbcdn.net");
  BrowserPolicy.content.allowImageOrigin("*.licdn.com");
  BrowserPolicy.content.allowImageOrigin("*.twimg.com");
  // BrowserPolicy.content.allowImageOrigin("*.googleusercontent.com");
  BrowserPolicy.content.allowImageOrigin('blob:');
  BrowserPolicy.content.allowImageOrigin('data:');
  BrowserPolicy.content.allowImageOrigin('*');

  BrowserPolicy.content.allowFontOrigin("fonts.gstatic.com");

  BrowserPolicy.content.allowFrameOrigin("*.facebook.com");
  BrowserPolicy.content.allowFrameOrigin("*.stripe.com");
  BrowserPolicy.content.allowFrameOrigin("*.youtube.com");

  //signed urls scheme
  BrowserPolicy.content.allowOriginForAll(Meteor.settings.S3.bucket + ".s3."+Meteor.settings.S3.region+".amazonaws.com");
  BrowserPolicy.content.allowOriginForAll("s3."+Meteor.settings.S3.region+".amazonaws.com/" + Meteor.settings.S3.bucket);

  //public url scheme
  BrowserPolicy.content.allowOriginForAll("s3-"+Meteor.settings.S3.region+".amazonaws.com/" + Meteor.settings.S3.bucket);
  BrowserPolicy.content.allowOriginForAll(Meteor.settings.S3.bucket + ".s3-"+Meteor.settings.S3.region+".amazonaws.com");

  //legacy urls
  BrowserPolicy.content.allowOriginForAll(Meteor.settings.S3.url);

  //files previews
  BrowserPolicy.content.allowOriginForAll("view.officeapps.live.com");
  BrowserPolicy.content.allowOriginForAll("*.officeapps.live.com");
  BrowserPolicy.content.allowOriginForAll("*.live.com");
  BrowserPolicy.content.allowOriginForAll("*.office.com");
  BrowserPolicy.content.allowOriginForAll("r.office.microsoft.com");
  BrowserPolicy.content.allowOriginForAll("*.office.microsoft.com");
  BrowserPolicy.content.allowOriginForAll("*.microsoft.com");

  //licences resources
  BrowserPolicy.content.allowFrameOrigin("creativecommons.org");
  BrowserPolicy.content.allowFrameOrigin("www.etalab.gouv.fr");
  BrowserPolicy.content.allowFrameOrigin("www.gnu.org");
  BrowserPolicy.content.allowFrameOrigin("artlibre.org");

  // BrowserPolicy.content.allowImageOrigin("licensebuttons.net");
  // BrowserPolicy.content.allowImageOrigin("*.creativecommons.org");
  // BrowserPolicy.content.allowImageOrigin("upload.wikimedia.org");

  BrowserPolicy.content.allowFontDataUrl();
});
