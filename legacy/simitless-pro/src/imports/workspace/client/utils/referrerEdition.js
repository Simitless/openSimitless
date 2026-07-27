import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './referrerEdition.html';

Template.referrerEdition.events({
  'click .event_openRefCodeEdit': async function(event, template){
    stopEvent(event, template, this);

    const workspace = new ReactiveVar(template.data.workspace);
    template.autorun(()=>{ workspace.set(Template.currentData().workspace) });
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.referrerChange, {data: ()=>{
      return { workspace: workspace.get() };
    }, width: "small"});
  },
});



Template.referrerChange.events({
  'submit .event_updateReferrer': function(event, template){
    stopEvent(event, template, this);
    Meteor.call('updateWorkspaceReferrer',
      template.data.workspace._id,
      event.target.referrerCode.value,
      async (error, result)=>{
        if(!processError(error,674)){
          const {default: toastr} = await import('/imports/tools/client/toastr.js');
          toastr.success(Locale.translate("done"));
          template.data.close && template.data.close();
        }
      }
    );
  }
});
