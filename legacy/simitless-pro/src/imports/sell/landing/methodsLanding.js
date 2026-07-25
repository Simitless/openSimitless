import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { slingshotGenerateDirective } from '/imports/tools/uploadZone/lib/directiveGenerator.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { Applications } from '/imports/database/collections/applications.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD methodsLanding.js");

slingshotGenerateDirective({
  name: "landingImage",
  allowedFileTypes: FileTools.formats.images,
  maxSize: FileTools.fileSizes.icon,
  acl: "public-read",
  authorize(authorizationContext) {
    return SystemRoles.hasRight('edit', 'landing', authorizationContext.appId, Meteor.user(), 246)(Meteor.userId(), 'landing-edit', );
  }
});


export const LandingFunctions = {
  createLanding: function (callerId, userId, appId) {
    SimLog.path({callerId, userId, appId});
    check(appId, String);

    const app = Applications.findOne({_id: appId}, {fields: {orgId: 1, i18n: 1, }});
    if(app){
      const exists = Landings.findOne({appId: appId},{fields: {_id: 1}});

      if(!exists){
        const modDate = (new Date()).toISOString();
        const landing = {
          appId: appId,
          orgId: app.orgId,
          published: false,
          changed: true,
          displaysection: true,
          displayfeatures: true,
          displaypricing: true,
          displayfaq: true,
          on:  modDate,
          by: userId,
          mod: modDate,
          modby: userId,
        };

        landing.i18n = {};
        for(let lang in app.i18n){
          landing.i18n[lang] ={
            name: Locale.field(app, 'name', app, lang),
            title: Locale.translate('landing_text_authoritative_source',{}, lang),
            sectionTitle: Locale.translate('landing_text_get_ahead',{}, lang),
            sectionSubTitle: Locale.translate('landing_text_info_is_power',{}, lang),
            featureTitle: Locale.translate('landing_text_best_chance',{}, lang),
            featureSubTitle: Locale.translate('landing_text_specialist_info',{}, lang),
            pricingTitle: Locale.translate('landing_text_simple_no_surprise',{}, lang),
            pricingSubTitle: Locale.translate('landing_text_no_contract',{}, lang),
          }
        }

        return Landings.insert(landing);
      }else{
        return exists._id;
      }
    }else{
      throwError(5111, {identifier: appId});
    }
  },
  publishLanding: function(callerId, userId, landingId){
    SimLog.path({callerId, userId, landingId});
    check(landingId, String);

    const landing = Landings.findOne({_id: landingId});
    if(landing){
      landing.landingId = landing._id;
      landing.by = userId;
      delete landing._id;
      delete landing.published;
      delete landing.changed;
      Landings.update({_id: landingId}, {$set: {published: true, changed: false}});
      LandingsPublished.upsert({landingId: landing.landingId},{$set: landing});
    }
  },
  unpublishLanding: function(callerId, userId, landingId){
    SimLog.path({callerId, userId, landingId});
    check(landingId, String);

    Landings.update({_id: landingId}, {$set: {published: false, changed: true}});
    LandingsPublished.remove({landingId: landingId});
  },
  deleteLanding: function(callerId, userId, landingId){
    SimLog.path({callerId, userId, landingId});
    check(landingId, String);

    LandingsPublished.remove({landingId: landingId});
    Landings.remove({_id: landingId});
  },
  updateLandingImage: function (callerId, userId, landingId, details) {
    SimLog.path({callerId, userId, landingId, details});
    check(landingId, String);
    check(details, Object);

    if(Meteor.isServer){
      const landing = Landings.findOne(landingId, {fields: {orgId: 1, appId: 1, image: 1}});
      if(landing && landing.image){
        import('/imports/tools/uploadZone/server/fileTools.js').then(({ FileToolsServer })=>{
          FileToolsServer.removeS3Document(landing.orgId, landing.image);
        });
      }
    }
    if(details){
      return Landings.update({ _id: landingId }, { $set: { image: details, mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }else{
      return Landings.update({ _id: landingId }, { $unset: { image: null}, $set:{mod: (new Date()).toISOString(), modby: Meteor.userId()}});
    }
  }
}

Meteor.methods({
  createLanding: function (appId) {
    SimLog.path({appId});
    check(appId, String);
    SystemRoles.checkHasRight('create', 'landing', appId, Meteor.user(), 320);
    return LandingFunctions.createLanding(Meteor.userId(), Meteor.userId(), appId);
  },
  publishLanding: function(landingId){
    SimLog.path({landingId});
    check(landingId, String);
    SystemRoles.checkHasRight('publish', 'landing', landingId, Meteor.user(), 321);
    return LandingFunctions.publishLanding(Meteor.userId(), Meteor.userId(), landingId);
  },
  unpublishLanding: function(landingId){
    SimLog.path({landingId});
    check(landingId, String);
    SystemRoles.checkHasRight('publish', 'landing', landingId, Meteor.user(), 322);
    return LandingFunctions.unpublishLanding(Meteor.userId(), Meteor.userId(), landingId);
  },
  deleteLanding: function(landingId){
    SimLog.path({landingId});
    check(landingId, String);
    SystemRoles.checkHasRight('delete', 'landing', landingId, Meteor.user(), 323);
    return LandingFunctions.deleteLanding(Meteor.userId(), Meteor.userId(), landingId);
  },
  updateLandingImage(landingId, details) {
    SimLog.path({landingId});
    check(landingId, Match.DocumentId);
    check(details, Match.Maybe(Object));
    SystemRoles.checkHasRight('delete', 'landing', landingId, Meteor.user(), 324);
    return LandingFunctions.updateLandingImage(Meteor.userId(), Meteor.userId(), landingId, details);
  },

});
