import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Types } from '/imports/database/collections/types.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import './listPrintModels.html';
import '/imports/style/page.css';

//console.log("LOAD listPrintModels.js");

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
          if(!s.isBlank(dataItem.displ)) status.set(Locale.translate('preparing_print') + '<br>' + model.name + ' - ' + dataItem.displ + ' - ' + (i+1) + '/' + dataItems.length); else status.set(Locale.translate('preparing_print') + '<br>' + model.name + ' - ' + (i+1) + '/' + dataItems.length);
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

  async function triggerPrint(html){ // trigger print with anti- anti-popup blocking by asking the user nicely to click print by presenting a preview (that may be approximate)
    const popup = window.open('', Locale.translate('print'));
    if(popup && popup.document){
      popup.document.write(html);
      popup.document.close();

      popup.focus();
      Meteor.setTimeout(()=>{ // give time to trigger load
        popup.print();
        popup.close();
      },250);
    }else{ // the anti-popup triggered, disploy preview for the user to click print
      const { bootbox } = await import('/imports/tools/client/bootbox.js');
      const bootboxPopup = bootbox.dialog({
        message: `<div class="mb-2" style="position: fixed;"><button class="btn btn-primary btn-sm event_confirmPrint"><i class="far fa-print fa-fw"></i> ${ Locale.translate('print') }</button></div><div class="clearfix mb-2"></div><div style="max-height: 100%"><div class="printPage target_printableContent" data-size="A4"> ${html} </div></div>`,
        backdrop: undefined,
        onEscape: true,
        size: 'large',
        className: 'pageModale'
      });
      $('.event_confirmPrint').on("click", ()=>{
        bootboxPopup.modal('hide');
        triggerPrint(html);
      });
    }
  }


Template.listPrintModels.events({
  'click .event_printDocument': async function(event, template){
    stopEvent(event, template, this);
    const html = await getDataModelContent(this.model,
      this.dataItems
      || (this.dataItemsIds && this.dataItemsIds.length > 0 && this.dataItemsIds.map((d)=>{return Data.get(this.type._id, d) || {_id: d};}))
      || (this.data && [this.data])
    );
    // https://coderwall.com/p/c5xzpw/printing-the-contents-of-a-div-with-javascript
    if(!s.isBlank(html)){
      await triggerPrint(html);
    }
  },
});
