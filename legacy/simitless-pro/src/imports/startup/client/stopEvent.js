import { SimLog } from '/imports/tools/simlog.js';

export function stopEvent(event, template, directContext = null, noLog = false, logOnly = false){
  // console.log("stopBubblingEvent", {event, template, directContext, noLog, logOnly});
  if(event){
    if(!logOnly){
      event.stopImmediatePropagation && event.stopImmediatePropagation();
      event.preventDefault && event.preventDefault();
      event.stopPropagation && event.stopPropagation();
    }

    if(!noLog) SimLog.event(event, template, directContext);

    // console.log("event", event);
    // if(event.ctrlKey && event.key == 's') {
    //   import('/imports/tools/client/popups/').then(async ({ Popups })=>{
    //     await Popups.alreadySaved();
    //   });
    //   return false;
    // }
  }
}


global.stopEvent = stopEvent;
