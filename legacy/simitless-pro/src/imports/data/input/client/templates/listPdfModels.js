import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Types } from '/imports/database/collections/types.js';
import { Locale } from '/imports/locales/';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import './listPdfModels.html';
import '/imports/style/page.css';

//console.log("LOAD listPdfModels.js");

  async function getDataModelContent(model, dataItems){
    if(dataItems && dataItems.length > 0){
      if(dataItems.length > 1){
        const { ReactiveVar } = await import('meteor/reactive-var'), { default: delay } = await import ('/imports/tools/delay.js'), {default: progressPopup} = await import('/imports/tools/client/progressPopup/');
        const progress = new ReactiveVar(0), status = new ReactiveVar('');
        progressPopup(()=>{
          return {progress: progress.get(), status: status.get()};
        }, /*autoCloseOn100:*/ true);

        let progressCount = 0;
        const incProgress = ()=>{ progress.set(Math.min(99,Math.floor((++progressCount)*100/dataItems.length))); };

        const htmls = [];
        for (let i = 0; i < dataItems.length; i++) {
          const dataItem = dataItems[i];
          htmls.push(dataItem && dataItem._id && await Meteor.callAsync('getRenderedModel', model._id, dataItem._id) || '');
          incProgress();
          if(!s.isBlank(dataItem.displ)) status.set(Locale.translate('preparing_export') + '<br>' + model.name + ' - ' + dataItem.displ + ' - ' + (i+1) + '/' + dataItems.length); else status.set(Locale.translate('preparing_print') + '<br>' + model.name + ' - ' + (i+1) + '/' + dataItems.length);
          await delay(500);
        }
        status.set(Locale.translate('done'));
        progress.set(100);
        await delay(500);
        return htmls.join('');
      }else{
        return await Meteor.callAsync('getRenderedModel', model._id, dataItems[0]._id);
      }
    }
  }



Template.listPdfModels.events({
  'click .event_exportDocument': async function(event, template){
    stopEvent(event, template, this);
    const dataItems = this.dataItems
    || (this.dataItemsIds && this.dataItemsIds.length > 0 && this.dataItemsIds.map((d)=>{return Data.get(this.type._id, d) || {_id: d};}))
    || (this.data && [this.data]);

    const content = await getDataModelContent(this.model, dataItems);

    if(!s.isBlank(content)){
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF('p', 'mm', 'a4');
      const name = (new Date().toISOString()) + '_' + Locale.field(this.type, 'name', this.app) + ((dataItems.length == 1)? '_' + dataItems[0].displ : '') + '.pdf';
      if(this.model.rich){
        doc.html(content, {
          callback: function (doc) {
            doc.save(name);
          },
          x: 10,
          y: 10,
        });
      }else{
        doc.text(content, 10, 10);
        doc.save(name);
      }
    }
  },
});
