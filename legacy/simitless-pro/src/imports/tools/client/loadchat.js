import { Meteor } from 'meteor/meteor';
import { Tracker } from 'meteor/tracker';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Locale } from '/imports/locales/';
import slidePanel from '/imports/tools/client/slidePanel/';

// import loadChat from '/imports/tools/client/loadchat.js';

export const isChatLoaded = new ReactiveVar(false);


export function loadChat({hideCookie = false, toggleOpen = false, openFeedbackFormOnAway = false} = {}){
  let script = null, Tawk_API, Tawk_LoadStart;
  hideCookie && Session.set('hideCookie', true); // avoid useless popup layering. If they want to chat with us, they are probably fine with the t&c.
  Tracker.autorun(function() {
    try{
      const language = Locale.getLanguage();
      const url = Locale.translate('chat_tawk_script');

      if(language && url && url != 'chat_tawk_script'){
        $('div[style*="z-index: 2000000000 !important;"]').remove()
        if(script) $(script).remove();
        _(global).keys().filter((k) => {
          return s.contains(k.toLowerCase(), "tawk")
        }).forEach((k)=>{
          delete global[k];
        });
        // $('script[src*="https://embed.tawk.to/58ffc5a164f23d19a89af3a8/1bel379g0"]').remove()

        // load
        Tawk_API=Tawk_API||{}, Tawk_LoadStart=new Date();
        script = document.createElement("script");
        const previousScript = document.getElementsByTagName("script")[0];
        script.async=true;
        script.src=url;
        script.charset='UTF-8';
        script.setAttribute('crossorigin','*');
        script.onload = function() {
          if(!isChatLoaded.get()){ // first time loading, show it
            // const check = 0;
            const handle = Meteor.setInterval(()=>{
              // console.log("Chat check loaded -", ++check, global.Tawk_API && global.Tawk_API.getStatus && global.Tawk_API.getStatus());
              if(global.Tawk_API && _.isFunction(global.Tawk_API.toggle) && _.isFunction(global.Tawk_API.getStatus)){
                const status = global.Tawk_API.getStatus();
                if(status == 'online'){
                  // console.log("Chat is loaded");
                  isChatLoaded.set(true);
                  toggleOpen && global.Tawk_API.toggle();
                  Meteor.clearInterval(handle);
                }else if(status == 'away' || status == 'offline'){
                  if(openFeedbackFormOnAway){
                    import('/imports/components/client/feedback.js').then(()=>{
                      slidePanel.showPanel('feedbackform');
                    });
                  }
                  isChatLoaded.set(true);
                  Meteor.clearInterval(handle);
                }
              }

            },1000);
          }
        };
        previousScript.parentNode.insertBefore(script,previousScript);
      }
    }catch(error){
      console.log("Tawk error when loading", JSON.stringify(error));
    }
  });
};

// EN: https://embed.tawk.to/58ffc5a164f23d19a89af3a8/default
// FR: https://embed.tawk.to/58ffc5a164f23d19a89af3a8/1bel379g0
