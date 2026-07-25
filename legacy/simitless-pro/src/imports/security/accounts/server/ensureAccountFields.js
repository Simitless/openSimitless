import { Meteor } from 'meteor/meteor';
import { Accounts } from '/imports/security/accounts/server/enhancedAccounts.js';
import { Random } from 'meteor/random';


function ensureFieldSet(fields){
  if(!fields) fields = {};
  if(!fields.$set) fields.$set = {};
  return fields;
};


export default function ensureAccountFields(user, fields = null){ // import ensureAccountFields from '/imports/security/accounts/server/ensureAccountFields.js';
  console.log("ENSURE ACCOUNT FIELDS", user && user._id, user && user.username);
  //ensure username
  if(!user.username){
    fields = ensureFieldSet(fields);

    const username =
      (user.emails && user.emails[0]
        && user.emails[0].address
        && user.emails[0].address.toLowerCase().split("@")[0])
      || (user.services
          && (user.services.google
              && user.services.google.email
              && user.services.google.email.toLowerCase().split("@")[0] )
          || (user.services.facebook
              && user.services.facebook.email
              && user.services.facebook.email.toLowerCase().split("@")[0] )
          || (user.services.microsoft
              && user.services.microsoft.emails
              && user.services.microsoft.emails.account
              && user.services.microsoft.emails.account.toLowerCase().split("@")[0] )
          || (user.services.twitter
              && user.services.twitter.email
              && user.services.twitter.email.toLowerCase().split("@")[0] )
          || (user.services.linkedin
              && user.services.linkedin.emailAddress
              && user.services.linkedin.emailAddress.toLowerCase().split("@")[0] )
         )
      || (user.profile && user.profile.name && s(user.profile.name).cleanDiacritics().classify().toLowerCase().value())
      || "user"+parseInt(Random.fraction()*100);
    let addAfter = "";
    while(Meteor.users.findOne({username: username+addAfter},{fields: {_id: 1}})){
      addAfter = Math.floor(Random.fraction()*1000);
    }
    fields.$set["username"] = username+addAfter;
  }


  //ensure email key
  if(!user.emailKey){
    fields = ensureFieldSet(fields);
    fields.$set["emailKey"] = Random.secret();
  }

  //ensure api key
  if(!user.apiKey){
    fields = ensureFieldSet(fields);
    fields.$set["apiKey"] = Random.secret();
  }

  // ensure referrer code
  if(!user.refcode){
    let newRefCode;
    do{
      newRefCode = 'R-'+Random.id(4).toLowerCase();
    }while(Meteor.users.findOne({refcode: newRefCode},{fields: {_id: 1}}));
    fields.$set["refcode"] = newRefCode;
  }

  //ensure there's a creation date
  let emailNewUser = false;
  if(!user.profile || (user.profile && !user.profile.on)){
    fields = ensureFieldSet(fields);
    fields.$set["profile.on"] = (new Date()).toISOString();
    emailNewUser = true; // mark to send the welcome emails and send later as they may need email settings to be set first
  }

  //ensure email preferences
  if(!user.profile || (user.profile && !user.profile.pref) || (user.profile && user.profile.pref && !user.profile.pref.email)){
    fields = ensureFieldSet(fields);
    //{ email: { "info" : true, "" : true, "" : true } };
    fields.$set["profile.pref.email.info"] = true;
    fields.$set["profile.pref.email.help"] = true;
    fields.$set["profile.pref.email.notif"] = true;
  }


  //check emails for the user
  if(user.services){
    if(user.services.google && user.services.google.email && !_.findWhere(user.emails, {address: user.services.google.email.toLowerCase()}))
      Accounts.addEmail(user._id, user.services.google.email.toLowerCase(), user.services.google.verified_email);
    if(user.services.facebook && user.services.facebook.email && !_.findWhere(user.emails, {address: user.services.facebook.email.toLowerCase()}))
      Accounts.addEmail(user._id, user.services.facebook.email.toLowerCase());
    if(user.services.microsoft && user.services.microsoft.email){
      if(user.services.microsoft.emails.preferred && !_.findWhere(user.emails, {address: user.services.microsoft.emails.preferred.toLowerCase()}))
        Accounts.addEmail(user._id, user.services.microsoft.emails.preferred.toLowerCase());
      if(user.services.microsoft.emails.business && !_.findWhere(user.emails, {address: user.services.microsoft.emails.business.toLowerCase()}))
        Accounts.addEmail(user._id, user.services.microsoft.emails.business.toLowerCase());
      if(user.services.microsoft.emails.personal && !_.findWhere(user.emails, {address: user.services.microsoft.emails.personal.toLowerCase()}))
        Accounts.addEmail(user._id, user.services.microsoft.emails.personal.toLowerCase());
      if(user.services.microsoft.emails.account && !_.findWhere(user.emails, {address: user.services.microsoft.emails.account.toLowerCase()}))
        Accounts.addEmail(user._id, user.services.microsoft.emails.account.toLowerCase());
    }
    if(user.services.twitter && user.services.twitter.email && !_.findWhere(user.emails, {address: user.services.twitter.email.toLowerCase()}))
      Accounts.addEmail(user._id, user.services.twitter.email.toLowerCase());
    if(user.services.linkedin && user.services.linkedin.email && !_.findWhere(user.emails, {address: user.services.linkedin.email.toLowerCase()}))
      Accounts.addEmail(user._id, user.services.linkedin.email.toLowerCase());
    //Slack service does not provide any details
  }

  //check for picture for the new user
  if(user.services && (!user.profile || (user.profile && !user.profile.avatarUrl))){
    if(user.services.linkedin && user.services.linkedin.pictureUrl){
      fields = ensureFieldSet(fields);
      fields.$set["profile.avatarUrl"] = user.services.linkedin.pictureUrl;
    }else if(user.services.twitter && user.services.twitter.profile_image_url_https){
      fields = ensureFieldSet(fields);
      fields.$set["profile.avatarUrl"] = user.services.twitter.profile_image_url_https;
    }else if(user.services.microsoft && user.services.microsoft.picture){
      fields = ensureFieldSet(fields);
      fields.$set["profile.avatarUrl"] = user.services.microsoft.picture;
    }else if(user.services.google && user.services.google.picture){
      fields = ensureFieldSet(fields);
      fields.$set["profile.avatarUrl"] = user.services.google.picture;
    }else if(user.services.facebook && user.services.facebook.picture){
      fields = ensureFieldSet(fields);
      fields.$set["profile.avatarUrl"] = user.services.facebook.picture;
    }
    //Slack service does not provide any details
  }

  if(emailNewUser){
    // Mailer.adminSendMail( "welcome", {userId: user._id});
    // Mailer.adminSendMail( "showingTheRopes", {userId: user._id});
    Meteor.call("sendFeedbackEmail", user && user.emails && user.emails[0] && user.emails[0].address, "New account created!", "A new user "+user && user.emails && user.emails[0] && user.emails[0].address+" created an account.");
  }

  return fields;
}
