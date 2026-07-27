import { Meteor } from 'meteor/meteor';
import { onFirstInteraction } from '/imports/tools/client/onFirstInteraction.js';
import loadCSSandPrint from '/imports/tools/loadCSSandPrint.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';


// inspiration from https://craig.is/killing/mice
async function loadHotKeys(){ // loaded on first interaction, below
  const {default: Mousetrap} = await import('mousetrap');

  function emailESEGFound(eseg){
    Meteor.call("sendFeedbackEmail", "EASTER EGG FOUND", "Simitless Easter Egg Found", "Easter Egg \"" + eseg + "\" found by user " + Meteor.userId() + ".", processErrorLoc(431));
  }

  Mousetrap.bind("mod+s", function(event){
    if (event.preventDefault) {
      event.preventDefault();
    } else {
        // internet explorer
        event.returnValue = false;
    }
    import('/imports/tools/client/popups/').then(async ({ Popups })=>{
      await Popups.alreadySaved();
    });
    // emailESEGFound("mod+s");
  });

  Mousetrap.bind("mod+p", function(event){
    if (event.preventDefault) {
      event.preventDefault();
    } else {
        // internet explorer
        event.returnValue = false;
    }
    loadCSSandPrint();
    // emailESEGFound("mod+p");
  });


  Mousetrap.bind('up up down down left right left right b a', async function(event) {
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.alert({
      size: "small",
      message: '<a href="https://en.wikipedia.org/wiki/Konami_Code" target="_blank" rel="noopener">Hello Konami fan!</a>',
      backdrop: undefined,
      buttons: {
         ok: {
           label: "Funny, let's get back to work...",
           className: 'btn-success'
         },
      }
    });
    emailESEGFound("up up down down left right left right b a");
  });

  Mousetrap.bind('d u c k', function(event){
    import('/imports/style/delay.css').then(async ()=>{
      const { bootbox } = await import('/imports/tools/client/bootbox.js');
      bootbox.alert({
        message: '<iframe width="100%" height="350" src="https://www.youtube.com/embed/-1NyIsZXeqU?start=10&autoplay=1&modestbranding=1" frameborder="0" allowfullscreen></iframe>',
        backdrop: undefined,
        buttons: {
          ok: {
            label: 'Quack!',
            className: 'btn-success delay delay10s'
          },
        }
      });
      emailESEGFound("d u c k");
    });
  });

  Mousetrap.bind('* w h a t', function(event){
    import('/imports/style/delay.css').then(async ()=>{
      const { bootbox } = await import('/imports/tools/client/bootbox.js');
      bootbox.alert({
        message: '<iframe width="100%" height="350" src="https://www.youtube.com/embed/oAT85B_icgg?autoplay=1&modestbranding=1" frameborder="0" allowfullscreen></iframe>',
        backdrop: undefined,
        buttons: {
          ok: {
            label: '<i class="fas fa-check"></i>',
            className: 'btn-success delay delay5s'
          },
        }
      });
      emailESEGFound("w h a t");
    });
  });

  Mousetrap.bind('* d e m o', function(event){
    import('/imports/style/delay.css').then(async ()=>{
      const { bootbox } = await import('/imports/tools/client/bootbox.js');
      bootbox.alert({
        message: '<iframe width="100%" height="350" src="https://www.youtube.com/embed/nOeuGByf7xk?autoplay=1&modestbranding=1" frameborder="0" allowfullscreen></iframe>',
        backdrop: undefined,
        buttons: {
          ok: {
            label: '<i class="fas fa-check"></i>',
            className: 'btn-success delay delay5s'
          },
        }
      });
      emailESEGFound("d e m o");
    });
  });

  // Mousetrap.bind('a s t l e y', function(event){
  //   import('/imports/style/delay.css').then(async ()=>{
  //     const { bootbox } = await import('/imports/tools/client/bootbox.js');
  //     bootbox.alert({
  //       message: '<iframe width="100%" height="350" src="https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&modestbranding=1" frameborder="0" allowfullscreen></iframe>',
  //       buttons: {
  //         ok: {
  //           label: 'Get me out of here!',
  //           className: 'btn-success delay delay20s'
  //         },
  //       }
  //     });
  //     emailESEGFound("a s t l e y");
  //   });
  // });

  Mousetrap.bind('t o t a k a', async function(event){
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.alert({
  		message: '<iframe width="100%" height="350" src="https://www.youtube.com/embed/ruFzO2X-h8w?start=10&autoplay=1&modestbranding=1" frameborder="0" allowfullscreen></iframe>',
      backdrop: undefined,
      buttons: {
         ok: {
           label: 'Yaaay! :-D',
           className: 'btn-success'
         },
      }
  	});
    emailESEGFound("t o t a k a");
  });

  // image does not exist anymore
  // Mousetrap.bind('e a r t h', async function(event){
  //   const { bootbox } = await import('/imports/tools/client/bootbox.js');
  //   bootbox.alert({
  // 		message: '<img loading="lazy" src="https://upload.wikimedia.org/wikipedia/commons/thumb/b/b2/Solar_Eclipse_of_November_3%2C_2013%2C_Observed_from_Space.gif/600px-Solar_Eclipse_of_November_3%2C_2013%2C_Observed_from_Space.gif" style="margin: auto;max-width: 100%;"><br><a href="https://commons.wikimedia.org/wiki/File:Solar_Eclipse_of_November_3,_2013,_Observed_from_Space.gif" class="float-right" targed="_blank">Image by Max R Punkt - CC BY-SA 4.0</a>',
  //     backdrop: undefined,
  //     buttons: {
  //        ok: {
  //          label: 'Get back to earth now!',
  //          className: 'btn-success'
  //        },
  //     }
  // 	});
  //   emailESEGFound("e a r t h");
  // });

  Mousetrap.bind('b l o b', async function(event){
    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    toastr.success("blob blob blob...","Blob");
    emailESEGFound("b l o b");
  });

  Mousetrap.bind('s e n d l o g', async function(event){
    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    if(console.logHistory && console.logHistory.length >  0){
      Meteor.call("sendFeedbackEmail", "user-system@simitless.com", "History log", JSON.stringify(console.logHistory, null, 2), processErrorLoc(582));
      toastr.success("Analysis data sent to base.","Analysis requested.");
    }else{
      toastr.success("No data available for analysis. Nothing sent.","Analysis requested.");
    }
  });

  Mousetrap.bind('h e l p r o u t e', async function(event){
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    const { Router } = await import('/imports/router/');
    bootbox.alert({
  		message: "The current route ID is: \""+Router.getRouteName()+"\"",
      buttons: {
         ok: {
           label: 'OK',
         },
      }
  	});
    emailESEGFound("h e l p r o u t e \" on route \""+Router.getRouteName());
  });

  Mousetrap.bind('a d m i n c o d e', async function(event){
    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    toastr.success("Admin code activated","Admin Code");
    console.log("admin code activated ss(()=>{})")
    import('/imports/tools/serverCode/client/');
  });

  // load json view in info boxes
  Mousetrap.bind('j s o n j s o n', async function(event){
    global.showjsonpopup = true;
    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    toastr.success('JSON view enabled in info boxes.');
  });
}

onFirstInteraction(loadHotKeys());
