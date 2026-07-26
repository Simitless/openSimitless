import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { DataOut } from '/imports/data/export/dataOut.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import fileSaver from 'file-saver';
import './exportData.html';

//console.log("LOAD exportData.js");

Template.exportDataButton.helpers({
  // hasDataToExport: function(type, parent, search, publicationId){
  //   return DataOut.fetchData(type._id, parent, search, publicationId).count() > 0;
  // }
});

Template.exportDataButton.events({
  "click .event_downloadThisData": function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_downloadThisData");
    const prevButtonContent = deactivatebutton(button);
    Meteor.setTimeout(() => { // free up computing cycle so that UI refreshes
      const csv = DataOut.csv( //TODO limit to current publication of "type.data.list" in case some data comes from somewhere else
        template.data.context.app,
        template.data.context.type,
        _.without(template.data.context.search.columns, "parent"),
        DataOut.fetchData(
          template.data.context.type._id,
          template.data.context.parent,
          _.extend({}, template.data.context.search, {lang: Locale.getLanguage()}),
          template.data.publicationId,
        ),
        {allowIncomplete: true}
      );
      fileSaver.saveAs(new Blob([csv], {type: "text/plain;charset=utf-8"}), DataOut.fileName(template.data.context.type,"csv"),template.data.context.app);
      reactivatebutton(button, prevButtonContent);
      template.$('.show').removeClass('show');
    }, 0);
  },
  "click .event_downloadAllData": function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_downloadAllData");
    const prevButtonContent = deactivatebutton(button);
    button.html(Locale.translate('data_export_keep_open'));

    Meteor.callWithLock("generateCSV",
      template.data.context.type._id,
      template.data.context.parent && template.data.context.parent._id,
      _.extend({}, template.data.context.search, {lang: Locale.getLanguage()}),
      (error,csv) => {
        processError(error,74);
        if(!error && csv){
          fileSaver.saveAs(new Blob([csv], {type: "text/plain;charset=utf-8"}), DataOut.fileName(template.data.context.type,"csv"), template.data.context.app);
        }
        reactivatebutton(button, prevButtonContent);
        template.$('.show').removeClass('show');
      }
    );
  }
});
