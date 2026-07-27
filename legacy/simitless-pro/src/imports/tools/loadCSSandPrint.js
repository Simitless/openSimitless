// import loadCSSandPrint from '/imports/tools/loadCSSandPrint.js';

export default function loadCSSandPrint(){
  import('/imports/style/print.css').then(()=>{
    // import('/node_modules/fullcalendar/dist/fullcalendar.print.css').then(()=>{
      window.print();
    // });
  });
}
