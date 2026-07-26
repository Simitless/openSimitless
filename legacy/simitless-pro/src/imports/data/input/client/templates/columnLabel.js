import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './columnLabel.css';
import './columnLabel.html';

//console.log("LOAD columnLabel.js");

function changeSort(context){
  const newSort = context.search && context.search.sort || [];
  let found = false;

  if(newSort.length == 1 && newSort[0].length == 2 && (newSort[0][0] == "mod" || newSort[0][0] == "score") && newSort[0][1] == -1){
    newSort.shift(); // remove first sort as it was default
  }

  for(let i = 0; i< newSort.length; i++){
    if(newSort[i][0] == context.column._id){ // found it
      if(newSort[i][1] == 1){ // exists ascending, toggle invert
        newSort[i][1] = -1;
      }else{ // exists descending, toggle off sort list
        newSort.splice(i, 1);
      }
      found = true;
      break;
    }
  }

  // not found, add it
  if(!found){
    newSort.unshift([context.column._id,1]);
  }

  //save
  context.search.update("sort", newSort);
}

Template.columnLabel.events({
  'click .event_changeSort': function(event, template){
    stopEvent(event, template, this);
    changeSort(template.data);
  },
  'click .event_openMenu': async function(event, template){
    stopEvent(event, template, this);
    const context = template.data;
    const selector = '.target_openMenu_'+context.column._id;

    if(context.column && context.column._id){

      // first time, import library
      if(!template.menuElement){
        await Promise.all([
          import('jquery-contextmenu'),
          import('jquery-contextmenu/dist/jquery.contextMenu.min.css')
        ]);
      }

      template.menuElement = template.$(selector);
      if(template.menuElement.length > 0){
        // rebuild menu
        //https://swisnl.github.io/jQuery-contextMenu/docs/items.html
        const items = {};
        items.sort = {
          name:
          (context.sortExplicit.get())?
            (
              (
                (context.sortDirection.get() == 1)?
                '<i class="fas fa-sort-down fa-fw"></i> ' + Locale.translate('data_sort_field_descending')
                : (
                  (context.sortDirection.get() == -1)?
                  '<i class="fas fa-sort-up fa-fw"></i> ' + Locale.translate('data_sort_field_ascending'): ''
                )
              ) + ((!context.uniqueSort.get())? '<small>('+ (context.sortOrder.get() + 1) +')</small>': '')
            ) : '<i class="fas fa-sort text-light noprint fa-fw"></i> ' + Locale.translate('data_sort_field_none'),
          isHtmlName: true,
          callback: (itemKey, opt, originalEvent)=>{
            if(originalEvent.button == 0){
              // console.log("MENU sort", itemKey, opt, originalEvent);
              changeSort(context);
            }else return false;
          }
        };

        items.info = {
          name: '<i class="fas fa-info fa-fw"></i> ' + Locale.translate('data_fields_input_about', {type_name: Locale.field(context.column, 'name', context.app)}),
          isHtmlName: true,
          callback: async (itemKey, opt, originalEvent)=>{
            if(originalEvent.button == 0){
              // console.log("MENU info", itemKey, opt, originalEvent);
              const { Popups } = await import('/imports/tools/client/popups/');
              await Popups.infoPopup(null, context.column, context.app); // object, column, app
            }else return false;
          }
        };

        // items.qr = {
        //   name: '<i class="fal fa-qrcode fa-fw"></i> ' +Locale.translate('data_fields_input_qr'),
        //   isHtmlName: true,
        //   callback: async (itemKey, opt, originalEvent)=>{
        //     if(originalEvent.button == 0){
        //       // console.log("MENU help", itemKey, opt, originalEvent);
        //       const { Popups } = await import('/imports/tools/client/popups/');
        //       await Popups.qrPopup(); // current object {column, value, parent}
        //     }else return false;
        //   }
        // };

        if(Locale.field(context.column, 'desc', context.app)){
          items.help = {
            name: '<i class="fas fa-question fa-fw"></i> ' +Locale.translate('data_fields_input_help', {type_name: Locale.field(context.column, 'name', context.app)}),
            isHtmlName: true,
            callback: async (itemKey, opt, originalEvent)=>{
              if(originalEvent.button == 0){
                // console.log("MENU help", itemKey, opt, originalEvent);
                const { Popups } = await import('/imports/tools/client/popups/');
                await Popups.helpPopup(null, context.column, context.app); // current object {column, value, parent}
              }else return false;
            }
          };
        }


        const hasSelectedData = (context.bulkEditable && context.bulkEditable.length > 0);
        const hasCurrentData = (context.dataContent && context.dataContent.length > 0);
        const currentData = (hasSelectedData && context.bulkEditable) || (hasCurrentData && context.dataContent.map(d=>d._id)) || null;

        if((hasSelectedData || hasCurrentData) && SystemFields.isStatsAble(context.column.as)){ // only for fields using the "kickback" system, not tables and other containers
          items.bulkStats = {
            name: '<i class="far fa-calculator text-success fa-fw"></i> '+Locale.translate(hasSelectedData ? 'data_fields_bulk_stats' : 'data_fields_current_stats'),
            isHtmlName: true,
            callback: async (itemKey, opt, originalEvent)=>{
              if(originalEvent.button == 0){
                const {default: importModule} = await import('/imports/tools/client/templateImport/dynamicImportsRegistry.js');
                await importModule('stats');
                const { Popups } = await import('/imports/tools/client/popups/');
                const values = await Meteor.callAsync('dataGetBulk', context.column.prts[context.column.prts.length - 1],
                  currentData,
                  context.column._id);
                await Popups.template(Template.dataStats, {
                  data: {
                    app: context.app,
                    type: context.column,
                    values,
                  }, width: 'medium', closeTxt: Locale.translate('done')
                });
              }else return false;
            }
          };
        }

        if((hasSelectedData || hasCurrentData) && SystemFields.isBulkEditable(context.column.as)){ // only for fields using the "kickback" system, not tables and other containers
          items.bulkEdit = {
            name: '<i class="far fa-pen text-info fa-fw"></i> '+Locale.translate(hasSelectedData ? 'data_fields_input_bulk_edit' : 'data_fields_input_current_edit'),
            isHtmlName: true,
            callback: async (itemKey, opt, originalEvent)=>{
              if(originalEvent.button == 0){
                const dataCount = currentData && currentData.length || 0;
                const values = await Meteor.callAsync('dataGetBulk', context.column.prts[context.column.prts.length - 1],
                  currentData,
                  context.column._id);

                await import('/imports/data/input/client/templates/dataInputPrompt.js');
                const { Popups } = await import('/imports/tools/client/popups/');

                const popup = await Popups.template(Template.dataInputPrompt, {
                  data: {
                    app: context.app,
                    type: context.column,
                    title: Locale.translate(hasSelectedData ? 'data_fields_input_bulk_edit' : 'data_fields_input_current_edit'),
                    message: (dataCount ? Locale.translate(hasSelectedData ?'selected_records':'records',{smart_count: dataCount}) : undefined),
                    values,
                    // value: null,
                    callbacks: {
                      save: async (value)=>{
                        for(dataId of currentData) {
                          try{
                            await Meteor.callWithLockAsync('updateData',
                              "MCUD10",
                              context.column.prts[context.column.prts.length-1],
                              dataId,
                              context.column._id,
                              value
                            );
                          }catch(e){
                            processError(e, 479);
                          }
                          const { default: delay } = await import ('/imports/tools/delay.js');
                          await delay(50); // rate limit
                        }
                      },
                      isValid: value => true,
                    },
                  }, width: "small",
                });

              }else return false;
            }
          };
        }

        if(SystemRoles.hasRight('edit', 'type', context.column._id, Meteor.user())){
          items.edit = {
            name: '<i class="fal fa-wrench text-warning fa-fw"></i> '+Locale.translate('data_fields_input_quick_edit'),
            isHtmlName: true,
            callback: (itemKey, opt, originalEvent)=>{
              if(originalEvent.button == 0){
                // console.log("MENU edit", itemKey, opt, originalEvent);
                Router.setQueryParam({edit: "type."+context.column._id});
              }else return false;
            }
          };
        }

        template.menuElement.contextMenu('destroy'); // destroy previous before reinitialization

        $.contextMenu({  // DOC: https://swisnl.github.io/jQuery-contextMenu/
          selector,
          trigger: 'left',
          items: items
        });
        template.menuElement.contextMenu(); // activate https://swisnl.github.io/jQuery-contextMenu/demo/trigger-custom.html
      }
    }
  },
});
