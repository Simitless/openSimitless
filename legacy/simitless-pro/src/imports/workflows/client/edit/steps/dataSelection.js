import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { selectRecords } from '/imports/tools/client/selectRecords.js';
import '/imports/tools/client/validationColors/';
import './dataSelection.html';

//console.log("LOAD dataSelection.js");

Template.dataSelection.events({
  'click .event_openDataSelection': async function(event, template){
    stopEvent(event, template, this);
    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(()=>{ reactiveContext.set(Template.currentData())});
    template.data.update(
      await selectRecords(()=>{
        const context = reactiveContext.get();
        return {
          appId: context.app._id,
          typeId: context.type._id,
          message: Locale.translate('data_select_from_list'),
          selected: context.currentVal
        };
      })
    );
  }
});
