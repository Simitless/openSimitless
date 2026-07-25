import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Applications } from '/imports/database/collections/applications.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types } from '/imports/database/collections/types.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';

// //console.log("LOAD appViewsEvent.js");

export const AppViewsEvents = {
  'click .event_createData': async function (event, template) {
		stopEvent(event, template, this);
    // const start = performance.now();

    // console.log("event_createData 1", performance.now() - start);
		const button = template.$(".event_createData");
    const prevButtonContent = deactivatebutton(button);

    try{
      const app = this.app;
      const type = this.type;
      const model = this.model;
      const parentTypeId = type.prts && type.prts[type.prts.length-1] || null;
      const parentType = parentTypeId && Types.findOne({_id: parentTypeId}) || null;

      // console.log("event_createData 2", performance.now() - start);

      if(model) console.log("create data from model", model);
      const ensureDataTypeCreationOnClient = [
        DataManager.getCollection(type._id),
        parentTypeId && DataManager.getCollection(parentTypeId)
      ];

      const selectMessage = Locale.translate('data_create_new_record_needs_parent', { parent_name: Locale.field(parentType, 'name', app), type_name: Locale.field(type, 'name', app)} )
      // use the provided parent or select one if the records need one or use null if there is no need for a parent

      // console.log("event_createData 3", performance.now() - start);

      const { selectRecords } = this.parent && this.parent._id && null || parentTypeId && await import('/imports/tools/client/selectRecords.js') || {};
      reactivatebutton(button, prevButtonContent); // reactivate temporarily in case the popup never returns anything (when closed, there is no cancel signal for now)
      const parentId = this.parent && this.parent._id || parentTypeId && (await selectRecords({appId: app._id, typeId: parentType._id, message: '<i class="fas fa-info-circle fa-lg"></i> '+selectMessage})) || null;

      if(!parentTypeId || parentTypeId && parentId){
        const button = template.$(".event_createData");
        const prevButtonContent = deactivatebutton(button);
        //insert a brand new data in the database, then go there
        const possibleFields = Types.find({_id: {$in: type.sub || []}}).fetch().filter((t)=>{return SystemFields.isBulkEditable(t.as)}).map(t=>t._id);
        // await import('/imports/data/input/client/methodsData.js');
        const dataId = await Meteor.callWithLockAsync("insertNewData",
          parentId || null,
          type._id,
          model && possibleFields && possibleFields.length > 0 && _.pick(model, ...possibleFields) || undefined); //parentId,typeid,field, newvalue = null

        reactivatebutton(button, prevButtonContent);

        // console.log("event_createData 4", performance.now() - start);

        if(template.data.selectMode){
          await import ('/imports/data/input/client/data.js');
          const { Popups } = await import('/imports/tools/client/popups/');

          // console.log("event_createData 5", performance.now() - start);
          await Popups.template(Template.dataLoader, {
            data: ()=>{
              // console.log("event_createData 6", performance.now() - start);
              return {
                app: Applications.findOne(template.data.app._id),
                type: Types.findOne(type._id),
                dataId: dataId,
                omitFields: [type._id],
                noHeader: true,
                noFooter: true,
                dataFieldsOnly: true,
              };
            },
            width: "medium",
            title: Locale.field(type, 'name', app),
            closeTxt: Locale.translate('continue'),
            close: ()=>{
              template.data.selectCallbacks.select(dataId);
            }
          });
          // console.log("event_createData 7", performance.now() - start);
        }else{
          // console.log("event_createData 8", performance.now() - start);
          if(!template.data.noRedirect && !type.noOpen && SystemFields.shouldRedirectAfterCreation(type.as)){

            // console.log("event_createData 9", performance.now() - start);
            goToEditRecord({
              app, type, dataId,
              mode: 'edit',
              tab: type.tab? type._id: null,
            });
          }
        }
      }else{
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.warning(selectMessage, Locale.translate('canceled'));
      }

      // console.log("event_createData 10", performance.now() - start);
    }catch(error){
      processError(error, 51);
      reactivatebutton(button, prevButtonContent);
      // console.log("event_createData 11", performance.now() - start);
    }
    // console.log("event_createData 12", performance.now() - start);
	},
  'click .event_openAdditionalCreateTemplate': async function (event, template) {
    stopEvent(event, template, this);

    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(()=>{ reactiveContext.set(Template.currentData())});
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template[this.templateName], {
      data: ()=>{
        const context = reactiveContext.get();
        return {
          app: context.app,
          type: context.type,
          parent: context.parent
        };
      }, width: "small"
    });
  },
  'click .event_openDataDetailsPopup': function (event, template) {
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: this.type,
      dataId: this.data._id,
      mode: Router.getQueryParam('mode') || (this.type && this.type.popMode) || 'view',
    });
  },
  'click .event_goToAppEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "app"});
  },
};
