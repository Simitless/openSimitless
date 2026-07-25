import './progressPopup.html';
// import progressPopup from '/imports/tools/client/progressPopup/';
// const {default: progressPopup} = await import('/imports/tools/client/progressPopup/');

export default async function progressPopup(
  reactiveProgressFunction /*()=> {return {progress: new ReactiveVar(0).get(), status: new ReactiveVar('').get()};}*/,
  autoCloseOn100 = true
){
  const { Popups } = await import('/imports/tools/client/popups/');

  const popup = await Popups.template(Template.progressPopupContent, {
    data: reactiveProgressFunction,
    closeButton: false,
    width: 'small',
  });

  if(autoCloseOn100){
    const { Tracker } = await import('meteor/tracker'),
          { default: delay } = await import ('/imports/tools/delay.js');
    Tracker.autorun(async ()=>{
      const { progress } = reactiveProgressFunction();
      if(progress >= 100){
        await delay((typeof autoCloseOn100 == "number" && autoCloseOn100) || 1500);
        popup.close();
      }
    });
  }

  return popup;
}
