import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';

// if (!Meteor.isCordova) {
//   Meteor.startup(function(){
//     if (!('serviceWorker' in navigator)) {
//       console.log('serviceWorker is not in navigator!');
//       return;
//     }
//     if (!!navigator.platform && ['iPad Simulator','iPhone Simulator','iPod Simulator','iPad','iPhone','iPod'].indexOf(navigator.platform) !== -1) {
//       console.log('iOS device then not register sw (was with error)!');
//       return;
//     }
//     navigator.serviceWorker
//       .register('/sw.js')
//       .then(() => console.log('serviceWorker registered with success!'))
//       .catch(error => console.error('Error registering serviceWorker!', error));
//   });
// }
