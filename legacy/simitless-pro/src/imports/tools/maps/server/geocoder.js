// import { Meteor } from 'meteor/meteor';
// import NodeGeocoder from 'node-geocoder';
// import { SimLog } from '/imports/tools/simlog.js';
//
//
// Meteor.startup(function(){
//   const geocoder = NodeGeocoder({
//     provider: 'opencage',
//     apiKey: Meteor.settings.public.mapping.geocoding
//   });
//
//   Meteor.methods({
//     geocode: async function(request) {
//       SimLog.path({request});
//       check(request, String);
//       //TODO additional credential checks? app access? data access? (users currently need to have access to the app to be able to have the key to then request signed url, this may suffice)
//       const result = await geocoder.geocode(request);
//       console.log("geocoding result", result);
//       return result;
//     },
//     reverseGeocode: async function(latLng) {
//       SimLog.path({latLng});
//       check(latLng, {lat: Number, lng: Number});
//       //TODO additional credential checks? app access? data access? (users currently need to have access to the app to be able to have the key to then request signed url, this may suffice)
//       const result = await geocoder.reverse(latLng);
//       console.log("reverse geocoding result", result);
//       return result;
//     }
//   });
// });
