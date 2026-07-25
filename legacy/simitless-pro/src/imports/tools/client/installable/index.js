import { Meteor } from 'meteor/meteor';

let deferredPrompt;

Meteor.installable = false;

window.addEventListener('beforeinstallprompt', (e) => {
    console.log("Installable app detected");
    Meteor.installable = true;
    deferredPrompt = e;
});

export async function installPrompt(){
  if (deferredPrompt !== null) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      deferredPrompt = null;
    }
  }
}
