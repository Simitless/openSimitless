// serviceWorker.js
// https://dev.to/jankapunkt/transform-any-meteor-app-into-a-pwa-4k44

import { Meteor } from 'meteor/meteor'

Meteor.startup(() => {

  if (!('serviceWorker' in navigator)) {
    console.warn('ServiceWorker api is not supported by the browser. Installation will not be available.');
  }else{
    // cleanup all previous service workers
    navigator.serviceWorker.getRegistrations().then(
      async function(registrations) {
        for(let registration of registrations) {
          console.log("UNREGISTER SERVICE WORKER", await registration.unregister()); 
        }
      });
//     navigator.serviceWorker
//     .register('/sw.js')
//     .then(() => console.log('service worker registered'))
//     .catch(error => {
//       console.warn('ServiceWorker registration failed: ', error)
//     });
  }
});



//https://love2dev.com/blog/how-to-uninstall-a-service-worker/#:~:text=On%20the%20right%2Dhand%20side,will%20unregister%20the%20service%20worker.
