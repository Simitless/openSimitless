

// load print CSS before print in case the print was not triggered from the events going through '/imports/tools/loadCSSandPrint.js'
window.onbeforeprint = async function(){
  await import('/imports/style/print.css');
  // import('/node_modules/fullcalendar/dist/fullcalendar.print.css')
};

window.matchMedia('print').addListener('change', async function(mql){
  // https://www.tjvantoll.com/2012/06/15/detecting-print-requests-with-javascript/
  if(mql.matches){ // to make sure it's only before print, no need to run it after print
    await import('/imports/style/print.css');
    // import('/node_modules/fullcalendar/dist/fullcalendar.print.css'); //TODO import only if there is a fullcalendar shown?
  }
});
