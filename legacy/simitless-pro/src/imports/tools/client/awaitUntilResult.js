import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';
// import { awaitUntilResult } from '/imports/tools/client/awaitUntilResult.js';


export async function awaitUntilResult(waitForResultFunction, timeout = 60000){ // 1 min default timeout
  if(typeof waitForResultFunction == 'function'){
    return await new Promise((resolve, reject) => {
      let computationWatcher = null;
      Tracker.autorun((computation)=>{ // wait for workspace to be properly created
        computationWatcher = computation;
        const result = waitForResultFunction();
        if(result){
          computation.stop();
          resolve(result);
        }
      });

      const ensureTimeout = (typeof timeout == 'number') && timeout || 60000;
      Meteor.setTimeout(()=>{
        computationWatcher.stop();
        reject(new Error('Waiting for value timeout ['+ensureTimeout+']'))
      }, ensureTimeout);
    });
  }
}
