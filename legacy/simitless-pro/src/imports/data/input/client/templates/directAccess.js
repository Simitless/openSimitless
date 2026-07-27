import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import '/imports/data/input/client/templates/selectData.js';
import './directAccess.html';
import './directAccess.css';

//console.log("LOAD directaccess.js");

Template.directAccess.onRendered(function(){
  Meteor.setTimeout(()=>{
    this.$('.accessField').focus();
  }, 1000);
});

Template.directAccess.events({
  'submit .event_directAccess': async function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".target_submitButtonGoDirect");
    const prevButtonContent = deactivatebutton(button);
    // check if data record exists (through meteor method, both on server and client)
    if(event.target.recordid.value){
      //parentId,typeid,field, newvalue = null
      const dataAccessible = await Meteor.callAsync("canDirectAccessData", template.data.type._id, event.target.recordid.value);
      if(dataAccessible && _.isArray(dataAccessible) && dataAccessible.length && dataAccessible.length > 0) {
        if(dataAccessible.length == 1){
          if(template.data.selectMode){
            await template.data.selectCallbacks.select(dataAccessible[0]._id);
          }else{
            goToEditRecord({
              app: template.data.app,
              type: template.data.type,
              dataId: dataAccessible[0]._id,
              mode: SystemRoles.hasRight('edit', 'data', dataAccessible[0], Meteor.user(), 236) ? 'edit' : 'view',
              tab: template.data.type.tab? template.data.type._id: null,
            });
          }
        }else{
          const reactiveContext = new ReactiveVar(template.data);
          template.autorun(()=>{ reactiveContext.set(Template.currentData())});
          const { Popups } = await import('/imports/tools/client/popups/');
            //select one record in popup
          const popup = await Popups.template(Template.selectData, {
            data: ()=>{
              const context = reactiveContext.get();
              return {
                app: context.app, type: context.type,
                dataItems: dataAccessible,
                select: async function(dataItem){
                  if(template.data.selectMode){
                    await template.data.selectCallbacks.select(dataItem._id);
                  }else{
                    goToEditRecord({
                      app: context.app,
                      type: context.type,
                      dataId: dataItem._id,
                      mode: SystemRoles.hasRight('edit', 'data', dataItem, Meteor.user(), 237) ? 'edit' : 'view',
                      tab: context.type.tab? context.type._id: null,
                    });
                  }
                  Meteor.setTimeout(function(){
                    popup.close();
                  }, 500);
                }
              }
            }, width: "small"
          });
        }
      }else{
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.warning(Locale.translate('data_direct_access_not_possible'));
      }
      reactivatebutton(button, prevButtonContent);
    }
  }
});
