



export function onFirstInteraction(actions){ // import onFirstInteraction from '/imports/tools/client/onFirstInteraction.js';
  if(typeof actions == 'function'){
    const wrappedActions = function(){
      document.removeEventListener('mousemove', wrappedActions, false);
      document.removeEventListener('keydown', wrappedActions, false);
      actions();
    }

    document.addEventListener('mousemove', wrappedActions, false);
    document.addEventListener('keydown', wrappedActions, false);
  }
}
