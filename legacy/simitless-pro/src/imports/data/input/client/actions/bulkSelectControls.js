import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import delay from '/imports/tools/delay.js';
import '/imports/data/input/client/templates/dataInputPrompt.js';
import './defaultEmailButtons.js';
import './copyEmailBulk.js';
import './editEmailSend.js';
import '/imports/style/glowBox.css';
import './bulkSelectControls.html';
import './bulkSelectControls.css';

//console.log("LOAD bulkSelectControls.js");

Template.bulkSelectControls.onCreated(function() {
  this.bulkSelectedComputation = null;
  this.backSelectComputation = null;

  this.autorun(()=>{
    const context = Template.currentData();

    if(
      context.objectInstance.bulkSelectMode.get()
      && (
        _.isEmpty(context.objectInstance.bulkSelected.curValue)
        && !_.isEmpty(context.context.search.ids)
        || _.isEqual(context.objectInstance.bulkSelected.curValue, context.context.search.ids)
      )
    ){
      context.objectInstance.bulkSelected.set(context.context.search.ids);
    }
  });
});

Template.bulkSelectControls.helpers({
  hasEmailField: function(type){
    SimLog.findIn(type.sub);
    return Types.find({_id: {$in: type.sub}, as: 'email'}).count() > 0;
  },
});

Template.bulkSelectControls.events({
  'click .event_selectAll': function(event, template){
    stopEvent(event, template, this);
    const listData = _.compact(template.data.objectInstance.data.dataContent.map((d)=>{ return d._id;}));
    template.data.objectInstance.bulkSelected.addToSet(listData);
  },
  'click .event_unselectAll': function(event, template){
    stopEvent(event, template, this);
    template.data.objectInstance.bulkSelected.pull(_.compact(template.data.objectInstance.data.dataContent.map((d)=>{ return d._id;})));
  },
  'click .event_clearSelect': function(event, template){
    stopEvent(event, template, this);
    template.data.objectInstance.bulkSelected.set([]);
  },
  'click .event_selectEverything': function(event, template){
    stopEvent(event, template, this);
    const button = template.data.objectInstance.$(".event_selectEverything");
    const prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("getDataIdsOfSearch",
      template.data.objectInstance.data.type._id,
      template.data.objectInstance.data.parent && template.data.objectInstance.data.parent._id || null,
      template.data.objectInstance.data.search.filter,
      template.data.objectInstance.data.search.text,
      function(error, result){
        template.data.objectInstance.bulkSelected.addToSet(result);
        reactivatebutton(button, prevButtonContent);
      }
    );
  },
  'click .event_deleteBulk': function(event, template){
    stopEvent(event, template, this);
    const dataIds = template.data.objectInstance.bulkSelected.get();
    const typeId = template.data.context.type._id;

    if(dataIds.length > 0){
      const button = template.data.objectInstance.$(".event_deleteBulk");
      const prevButtonContent = deactivatebutton(button);
      new Confirmation({
        message: Locale.translate('data_delete_confirm_numbers', {smart_count: dataIds.length}) ,
        title: Locale.translate('data_delete_confirm_title'),
        cancelText: Locale.translate('button_cancel'),
        okText: Locale.translate('button_delete'),
        success: false // whether the button should be green or red
      }, function (result) {
        if(result){
          Meteor.callWithLock("deleteData", typeId, dataIds, (error, result) => {
            if(!processError(error,373)) {
              template.data.objectInstance.bulkSelected.set([]);
              reactivatebutton(button, prevButtonContent);
            }
          });
        }else{
          reactivatebutton(button, prevButtonContent);
        }
      });
    }
  },
  'click .event_mailLinkBulk': async function(event, template){
    stopEvent(event, template, this);
    const dataIds = template.data.objectInstance.bulkSelected.get();
    const typeId = template.data.objectInstance.data.type._id;
    if(dataIds.length > 0){
      const button = template.data.objectInstance.$(".event_mailLinkBulk");
      const prevButtonContent = deactivatebutton(button);

      try{
        const result = await Meteor.callWithLockAsync("mailLinkBulk", typeId, dataIds);
        // console.log("processing mailing Bulk link", {typeId, dataIds, error, result});
        if(result && result.length > 0){
          const { Popups } = await import('/imports/tools/client/popups/');
          if(result.length <= 50){
            await Popups.template(Template.defaultEmailButtons, {data: {emails: result}, width: "small"});
          }else{
            //open text copy template as too big for url
            await Popups.template(Template.copyEmailBulk, {data: {emails: result}, width: "small"});
          }
        }else{
          import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
            toastr.warning(Locale.translate('data_bulk_email_no_addresses'));
          });
        }
      }catch(error){
        processError(error, 379);
      }finally{
        reactivatebutton(button, prevButtonContent);
      }
    }
  },
  'click .event_mailOpenOwnSmtp': async function(event, template){
    stopEvent(event, template, this);
    const dataIds = template.data.objectInstance.bulkSelected.get();
    const typeId = template.data.objectInstance.data.type._id;
    if(dataIds.length > 0){
      const button = template.data.objectInstance.$(".event_mailOpenOwnSmtp");
      const prevButtonContent = deactivatebutton(button);

      try{
        const result = await Meteor.callWithLockAsync("mailLinkBulk", typeId, dataIds);
        if(result && result.length > 0){
          const { Popups } = await import('/imports/tools/client/popups/');
          await Popups.template(Template.editEmailSend, {data: {app: template.data.context.app, emails: result}, width: "medium"});
        }else{
          import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
            toastr.warning(Locale.translate('data_bulk_email_no_addresses'));
          });
        }
      }catch(error){
        processError(error, 533);
      }finally{
        reactivatebutton(button, prevButtonContent);
      }
    }
  },
  'click .event_toggleFilterInSelected': function(event, template){
    stopEvent(event, template, this);
    template.data.context.search.update("ids", template.data.objectInstance.bulkSelected.get())
  },
  'click .event_editFieldBulk': async function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show');
    const eventContext = this;
    const dataCount = eventContext.dataIds && eventContext.dataIds.length || 0;
    const values = await Meteor.callAsync('dataGetBulk', eventContext.parent._id, eventContext.dataIds, eventContext.type._id);
    const { Popups } = await import('/imports/tools/client/popups/');
    // console.log('UPDATE', eventContext.dataIds.join(', ') );
    const popup = await Popups.template(Template.dataInputPrompt, {
      data: {
        app: eventContext.app,
        type: eventContext.type,
        title: Locale.translate('data_fields_input_bulk_edit'),
        message: (dataCount ? Locale.translate('selected_records',{smart_count: dataCount}) : undefined),
        values,
        // value: null,
        callbacks: {
          save: async (value)=>{
            for(dataId of eventContext.dataIds) {
              try{
                await Meteor.callWithLockAsync('updateData',
                  "MCUD1",
                  eventContext.parent._id,
                  dataId,
                  eventContext.type._id,
                  value
                );
              }catch(e){
                processError(e, 481);
              }
              await delay(50); // rate limit
            }
          },
          isValid: value => true,
        },
      }, width: "small",
    });
  },
  'click .event_viewStatsBulk': async function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show');
    const eventContext = this;
    const {default: importModule} = await import('/imports/tools/client/templateImport/dynamicImportsRegistry.js');
    await importModule('stats');
    const { Popups } = await import('/imports/tools/client/popups/');
    const values = await Meteor.callAsync('dataGetBulk', eventContext.parent._id, eventContext.dataIds, eventContext.type._id);
    await Popups.template(Template.dataStats, {
      data: {
        app: eventContext.app,
        type: eventContext.type,
        values,
      }, width: 'medium', closeTxt: Locale.translate('done')
    });
  },
  'click .event_downloadSelectedData': async function(event, template){
    stopEvent(event, template, this);
    const dataIds = template.data.objectInstance.bulkSelected.get();
    const typeId = template.data.context.type._id;

    if(dataIds.length > 0){
      const button = template.data.objectInstance.$(".event_downloadSelectedData");
      const prevButtonContent = deactivatebutton(button);

      try{
        const fileSaver = await import('file-saver');
        const { DataOut } = await import('/imports/data/export/dataOut.js');

        const csv = await Meteor.callWithLockAsync("generateCSV", typeId, null,
          {ids: dataIds, columns: template.data.context.search.columns, lang: Locale.getLanguage()},
        );

        if(csv){
          fileSaver.saveAs(new Blob([csv], {type: "text/plain;charset=utf-8"}), DataOut.fileName(template.data.context.type,"csv"),template.data.context.app);
        }
        reactivatebutton(button, prevButtonContent);
        template.$('.show').removeClass('show');

      }catch(error){
        processError(error,571);
      }
    }
  },
});

// Template.bulkSelectControls.onDestroyed(function() {
//   this.data.context.search.update("ids", null);
// });
