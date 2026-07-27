import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Quotas } from '/imports/tools/quotas/';
import { mostSimilarString } from '/imports/tools/likeliness.js';
import { Types } from '/imports/database/collections/types.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { DataMigration } from '/imports/data/input/dataMigration.js';
import { cardStackSlideNextTypes, cardStackSlidePreviousTypes } from '/imports/tools/client/cardStack/cardStack.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import Papa from 'papaparse';
import { Tracker } from 'meteor/tracker';
import { selectRecords } from '/imports/tools/client/selectRecords.js';
import '/imports/tools/client/transition/transition.js';
import '/imports/security/client/noaccess.js';
import '/imports/app/client/appaccess.js';
import '/imports/app/client/typeSelector/selectType.js';
import '/imports/components/client/loadingSentence.js';
import './importData.html';
import './importData.css';
import '/imports/style/boardProgressCircles.css';
import '/imports/style/squareButtons.css';
import '/imports/style/delay.css';
import '/imports/style/glowBox.css';
import '/imports/style/real-world.css';
import '/imports/style/icon-toggle.css';

//console.log("LOAD importData.js");

// local collection to store the import while working on it
const Import = new ReactiveVar();
const ImportErrors = new ReactiveVar();
const PreviewResults = new ReactiveVar();
const ColumnMap = new ReactiveVar({});
const tabsOrder = ['from', 'to', 'settings', 'duplicate', 'proceed'];
const Imported = new ReactiveVar(0);
const IsRead = new ReactiveVar(0);

const PREVIEWSTEP = 100;

let columnsDefinitions = null;
async function defineColumns(app){
  // prepare converters and source mapping
  const titles = _.keys(ColumnMap.get());
  const results = new Array(titles.length);
  for (let i = 0; i < titles.length; i++) {
    results[i] = await buildColumnDefinition(app, titles[i]);
  }
  columnsDefinitions = _.compact(results);
}

async function buildColumnDefinition(app, col){
  const newSub = Import.getFromObject("newSub");
  if(!s.isBlank(col) && (ColumnMap.getFromObject(col) || (newSub && newSub[col]))){
    const type = (ColumnMap.getFromObject(col) && Types.findOne({_id: ColumnMap.getFromObject(col)})) || (newSub && newSub[col] && newSub[col].as && {as: newSub[col].as});
    if(type){
      const converter = (await DataMigration.getConverter('text', type.as));
      const unit = Locale.field(type, 'unit', app);
      const unitlessParser = (unit)? (val)=>{ return (""+val).replace(unit, "").trim();} : (val)=>{return val;};
      const ret = {
        source: col,
        as: type.as,
        name: Locale.field(type, 'name', app),
        storeAs: SystemFields.getFieldType(type.as).storeAs,
        converter,
        converterFunction: (val, options)=>{return converter.fn(unitlessParser(val),options);},
        converterOptions: {},
      };
      if(type._id) ret._id = type._id;
      return ret;
    }
  }
  return null;
}

const BUFFER_SIZE = 30;
let rowBuffer = [];
function insertBufferedData(parser){
  // insert data and wait for response to resume parser
  if(rowBuffer && rowBuffer.length > 0 && !Import.getFromObject("abort")){
    if(parser) parser.pause();
    // try{ // not an async call, error handling is in callback
      // const parentId = Import.getFromObject("parentId");
      // const parentColumn = Import.getFromObject("parentColumn");
      // console.log("insertNewDataOnServer", rowBuffer);
      Meteor.callWithLock("insertNewDataOnServer",
          Import.getFromObject("parentId") || ( Import.getFromObject("parentColumn") && rowBuffer.length == 1 && rowBuffer[0] && rowBuffer[0].parentId ) || null, // global parent or parentColumn and one record or null for base records
          Import.getFromObject("typeId"),
          rowBuffer,
          {isImport: true},
      function(error, result){
        if(!processError(error,371)){
          if(result) Imported.inc((_.isArray(result) && result.length) || 1);
          if(parser) {
            Meteor.setTimeout(()=>{ parser.resume();}, 200); // add a delay so other process happen before continuing
          }
        }else{
          if(error.error == 5023){ // ignore errors about parentdata missing, just an incomplete impoting file, and proceed
            if(parser) {
              Meteor.setTimeout(()=>{ parser.resume();}, 200); // add a delay so other process happen before continuing
            }
          }else{
            if(parser) parser.abort();// in case of other errors, abort import
          }
        }
      });
    // }catch(error){
    //   console.log(error);
    //
    // }
    rowBuffer = []; // reset buffer right after sending
  }else{
    console.log("insert data from rowBuffer, no data to insert or insert aborted - DONE");
  }
}


const parsingIndicator = new ReactiveVar(false);
function isParsing(){
  return parsingIndicator.get();
}

async function parseImport(preview){
  parsingIndicator.set(true);
  const importData = Import.curValue; // Import.get() but not reactive
  const app = Applications.findOne(importData.appId);

  if(importData.content || importData.file){
    ImportErrors.set(null);

    const config = {
      skipEmptyLines: true,
      header: importData.header,
      delimiter: importData.delimiter,
      newline: importData.newline,
      quoteChar: importData.quoteChar || '"',
      encoding: importData.encoding,
      comments: importData.comments,
      error: (error) => {ImportErrors.push(error)},
      // dynamicTyping: false,
      // beforeFirstChunk: undefined,
    }

    // compute the import preview
    if(preview && preview > 0) {
      config.preview = preview;
      config.complete = function(results, parser){
        if(importData.typeId && (!PreviewResults.curValue /* PreviewResults.get() but not reactive */)){ // not initialized yet
          const type = Types.findOne({_id: importData.typeId}, {fields: {sub: 1, appId: 1}});
          if(type){
            if(type.sub && _.isArray(type.sub)){
              if(results.meta && results.meta.fields){
                const takenTypes = []; // avoid types to be selected twice //TODO make it so that the best match is taken rather than the first one only
                const importableFields = SystemFields.getListOfImportableFields();
                for(let i = 0; i < results.meta.fields.length; i++){
                  SimLog.findIn(type.sub, importableFields);
                  const subTypes = Types.find({ _id: {$in: type.sub, $nin: takenTypes}, as: {$in: importableFields}, ro: {$ne: true}}, {fields: {i18n: 1}});
                  //searches all languages for a matching name (but with app lang as priority)
                  //TODO make that the mostSimilarString search returns the typeId directly
                  //TODO add filtering by data type to ensure compatibility (text, number, date, boolean)

                  if(subTypes.count()>0){
                    const fieldName = results.meta.fields[i];
                    const allLangs = [app.lang]; if(app.langs && app.langs.length > 0) allLangs.push(...app.langs);
                    const humanizedName = s.humanize(fieldName);
                    for (let j = 0; j < allLangs.length; j++) {
                      const bestName = mostSimilarString(subTypes, 'i18n.'+allLangs[j]+'.name', humanizedName, -1);
                      if(bestName){
                        SimLog.findIn(type.sub, importableFields);
                        const recommendedType = Types.findOne({
                          _id: {$in: type.sub, $nin: takenTypes},
                          as: {$in: importableFields},
                          ro: {$ne: true},
                          ['i18n.'+allLangs[j]+'.name']: bestName
                        });
                        if(recommendedType){
                          ColumnMap.setInObject({[fieldName]: recommendedType._id});
                          takenTypes.push(recommendedType._id);
                          break; // found one, leave search loop
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
        PreviewResults.set(results);
        ImportErrors.set(results.errors);
        parsingIndicator.set(false);
      }
    // this is not a preview, all has been configured, proceed with actual import
    }else{
      Import.setInObject({processing: true}); // set processing indicator

      // create types where needed
      if(importData.newType && importData.newType.name){
        importData.typeId = await Meteor.callAsync("createType",
          null, // no parent, only main types for not
          null, // insert at the end for now as well, no choice where it goes for now
          importData.newType.as,
          {
            appId: app._id,
            orgId: app.orgId,
            name: importData.newType.name,
          }
        );
      }

      const keys = importData.newSub && _.keys(importData.newSub);
      if(importData.newSub && keys && keys.length > 0){
        for(let key of keys){
          ColumnMap.setInObject({[key]:
            await Meteor.callAsync("createType",
              importData.typeId, // no parent, only main types for not
              null, // insert at the end for now as well, no choice where it goes for now
              importData.newSub[key].as,
              { name: importData.newSub[key].name }
            )}
          );
        };
      }

      // ensure columns definitions exists so that importStep can work
      if(!columnsDefinitions) await defineColumns(app);


      const parentColumn = Import.getFromObject('parentColumn');
      const bufferSize = (!!parentColumn && 1) || BUFFER_SIZE;
      // now, finish creating the import with papa parse
      // console.log("CONFIG", config);
      if(importData.file){
        // config.worker = true, // impossible to pause with webworker
        config.step = function importStep(results, parser){
          if(!results.meta.aborted){
            if(parser && Import.getFromObject("abort")){
              parser.abort();
            }else{
              // console.log("RESULT STEP DATA", results);
              //NOTE: parseImport() should have already checked that columnsDefinition exists at this point
              const newData = _.object(columnsDefinitions.map((col)=>{
                return [ col._id, col.converterFunction(results.data[col.source], col.converterOptions) ];
              }));
              if(parentColumn) newData.parentId = results.data[parentColumn];
              rowBuffer.push(newData);
              IsRead.inc();

              if(rowBuffer.length >= bufferSize) insertBufferedData(parser || null);
            }
          }
        };
        config.complete = (results, file) => {
          insertBufferedData(); // complete inserting the last results in the buffer
          Meteor.setTimeout(()=>{
            parsingIndicator.set(false);
            Import.setInObject({complete: true, processing: false});
          }, 1500);
        };
      }else if(importData.content) {
        config.complete = function(results){

          // console.log("RESULT DATA COMPLETE", results);
          //importStep for complete data
          if(!results.meta.aborted){
            // process all data
            for (row of results.data) {
              //NOTE: parseImport() should have already checked that columnsDefinition exists at this point
              const newData = _.object(columnsDefinitions.map((col)=>{
                return [ col._id, col.converterFunction(row[col.source], col.converterOptions) ];
              }));
              if(parentColumn) newData.parentId = row[parentColumn];
              rowBuffer.push(newData);
              IsRead.inc();

              if(rowBuffer.length >= bufferSize) insertBufferedData(null);
            }
          }

          insertBufferedData(); // complete inserting the last results in the buffer
          Meteor.setTimeout(()=>{
            parsingIndicator.set(false);
            Import.setInObject({complete: true, processing: false});
          }, 1500);
        }
      }
    }
    Papa.parse((importData.content && importData.content.length > 0 && importData.content) || importData.file, config);
  }
}

function resetInputConfig(currentTypeId = null, keepInput = false){
  if(keepInput) {
    Import.setInObject({typeId: currentTypeId, newType: {as: "table"}});
  }else{
    const appUrlid = Router.getParam("appUrlId");
    const app = Applications.findFromUrlId(appUrlid, {fields: {_id: 1}});
    Import.set(null);
    Import.setInObject({
      header: true,
      typeId: currentTypeId,
      newType: {as: "table"},
      from: "file",
      tab: "from",
      delimiter: "",
      newline: "",
      quoteChar: '"',
      encoding: "",
      comments: false,
      deduplicate: false,
      previewSize: PREVIEWSTEP,
      appId: app._id,
    });
  }
  ImportErrors.set(null);
  PreviewResults.set(null);
  ImportErrors.set(null);
  ColumnMap.set({});
  Imported.set(0);
  IsRead.set(0);
  columnsDefinitions = null;
  rowBuffer = [];
}

function isDisabledTab(tabId, dataImport){
  //disable all tabs if processing to avoid random navigating away
  if(tabId != "proceed" && (dataImport.complete || dataImport.processing)) return true;
  const type = (dataImport.typeId && Types.get(dataImport.typeId)) || null;

  // console.log("isDisabled", tabId, {type, prts: type && type.prts, parentId: dataImport.parentId, parentColumn: dataImport.parentColumn,
  //   proceed :(type && type.prts && type.prts.length > 0 && (dataImport.parentId || dataImport.parentColumn)) || (type && (!type.prts || type.prts.length <= 0))});

  let ret = false;
  switch(tabId){
    case "proceed": ret = ret
          || (
                ((quotaUseFromSettings(dataImport, PreviewResults.get()) * (Quotas.typeTheoreticalQuotaUse(dataImport.typeId) + _.keys(dataImport.newSub).length)) <= 0)
              || !((type && type.prts && type.prts.length > 0 && (dataImport.parentId || dataImport.parentColumn)) || (type && (!type.prts || type.prts.length <= 0)))
             );
    case "duplicate":
    case "settings":  ret = ret || !(dataImport.typeId || (dataImport.newType && dataImport.newType.name && dataImport.newType.name.length > 0));
    case "to":        ret = ret || !(dataImport.content || dataImport.file || dataImport.url);
                      return ret;
    case "from":      return false;
    default:          return true;
  }
}

Template.importData.onCreated(function(){
  const currentImport = Import.get();
  const currentTypeId = Router.getParam('typeId');
  const appUrlid = Router.getParam("appUrlId");
  const app = Applications.findFromUrlId(appUrlid, {fields: {_id: 1}});


  if(currentImport && currentImport.appId == app._id){
    if(currentImport.complete || currentImport.abort || currentTypeId && currentTypeId != currentImport.typeId){
      resetInputConfig(currentTypeId);
    }
  }else{
    if(currentTypeId){
      resetInputConfig(currentTypeId);
    }else{
      resetInputConfig();
    }
  }

  if(Meteor.isDeveloppement){
    this.autorun(function () {
      console.log('Import update', {import: Import.get(), preview: PreviewResults.get(), columns: ColumnMap.get()});
    });
  }
});

function nextTab(dataImport){
  let filteredTabs = (dataImport.deduplicate)? tabsOrder : _.filter(tabsOrder, (item)=>{ return item != "duplicate"});
  // filteredTabs = (!dataImport.typeId)? filteredTabs : _.filter(filteredTabs, (item)=>{ return item != "to"});// skip 'to' for the next button if a type is already selected
  const tabIndex = filteredTabs.indexOf(dataImport.tab);
  return (tabIndex < filteredTabs.length)? filteredTabs[tabIndex+1]:"";
}

function getDataImport(){
  return Import.get();
}

Template.importData.helpers({
  getDataImport,
});

function cancelEvent(event, template) {
  stopEvent(event, template, this);
  new Confirmation({
    message: Locale.translate('app_import_cancel_text'),
    title: Locale.translate('app_import_cancel_title'),
    cancelText: Locale.translate('app_import_continue'),
    okText: Locale.translate('app_import_cancel'),
    success: false // whether the button should be green or red
  }, (valid)=>{
    if(valid){ resetInputConfig(Router.getParam('typeId')); }
  });
}

Template.importData.events({
  'click .disabled': function(event, template){
    stopEvent(event, template, this);
  },
  'click .event_goToNextTab': function(event, template){
    stopEvent(event, template, this);
    Import.setInObject({tab: nextTab(getDataImport())});
  }
});

Template.importDataNavigation.helpers({
  isDisabledTab,
  maybeOverQuota: (dataImport, workspace)=>{
    const preview = PreviewResults.get();
    if(preview && !(dataImport.complete || dataImport.processing)){
      const newQuota = (quotaUseFromSettings(dataImport, preview) * (Quotas.typeTheoreticalQuotaUse(dataImport.typeId) + _.keys(dataImport.newSub).length));
      return Quotas.dataQuotas(workspace.billing) <= (workspace.billing.objUsage + (newQuota *1.1)); // 10% margin
    }else return false;
  },
  nextTab,
  // notPrevTab: function(tab, dataImport){
  //   return !(tabsOrder.indexOf(tab) <= tabsOrder.indexOf(dataImport.tab));
  // }
});

Template.importDataNavigation.events({
  'click .event_cancelImport': cancelEvent,
});


function resetInputInfo(){
  Import.deleteInObject("content");
  Import.deleteInObject("file");
  Import.deleteInObject("url");
  PreviewResults.set(null);
  ImportErrors.set(null);
};

Template.importDataFrom.events({
  'click .event_useFile': function (event, template) {
    stopEvent(event, template, this);
    if(template.data.dataImport.from != "file"){
      resetInputInfo();
      Import.setInObject({from: "file"});
    }else{
      template.$('.target_shakeOnClick').addClass('wobble-once');
      Meteor.setTimeout(()=>{template.$('.wobble-once').removeClass('wobble-once');},2000);
    }
  },
  'click .event_useText': function (event, template) {
    stopEvent(event, template, this);
    if(template.data.dataImport.from != "text"){
      resetInputInfo();
      Import.setInObject({from: "text"});
    }else{
      template.$('.target_shakeOnClick').addClass('wobble-once');
      Meteor.setTimeout(()=>{template.$('.wobble-once').removeClass('wobble-once');},2000);
    }
  },
  'click .event_useUrl': function (event, template) {
    stopEvent(event, template, this);
    if(template.data.dataImport.from != "file"){
      resetInputInfo();
      Import.setInObject({from: "url"});
    }else{
      template.$('.target_shakeOnClick').addClass('wobble-once');
      Meteor.setTimeout(()=>{template.$('.wobble-once').removeClass('wobble-once');},2000);
    }
  },
  'change input[type="file"].event_loadFileArea': function(event, template){
    stopEvent(event, template, this);
    const files = event.target.files;
    if(files.length > 0){
      const file = files[0];
      resetInputInfo();
      Import.setInObject({file: file});
      // if(template.data.dataImport && template.data.dataImport.typeId){
      //   Router.go(`/a/${template.data.app.urlid}/type/${template.data.dataImport.typeId}/import/settings`)
      // }else{
      //   Router.go(`/a/${template.data.app.urlid}/import/to`)
      // }
    }
  },
  'blur/change/input .event_textContent': _.debounce(function(event, template){
    stopEvent(event, template, this);
    const value = event.target.value;
    resetInputInfo();
    Import.setInObject({content: value});
  }, 500),
  'blur/change/input .event_urlContent': _.debounce(async function(event, template){
    stopEvent(event, template, this);
    const xhr = new XMLHttpRequest();
    xhr.open('HEAD', event.target.value, false);
    xhr.send();
    if (xhr.status == "200") {
      resetInputInfo();
      Import.setInObject({url: event.target.value});
    } else {
      const {default: toastr} = await import('/imports/tools/client/toastr.js');
      toastr.warning(Locale.translate('app_import_file_not_reachable'))
    }
  }, 1500),
});


Template.dataImportTypeSelectCardPiles.onCreated(function(){
  this.typeExtended = new ReactiveVar(null);

  this.autorun(() => {
    if(this.data.types && this.data.dataImport.typeId){
      const selectedType = Types.findOne({_id: this.data.dataImport.typeId},{ fields: {prts: 1}});
      if(selectedType && selectedType.prts){
        const selected = _.intersection(this.data.types.map((t)=>{return t._id;}), selectedType.prts);
        if(selected.length >0){
          this.typeExtended.set(selected[0]);
        }
      }
    }
  });
});

Template.dataImportTypeSelectCardPiles.helpers({
  getTypeExtendedSub: function(typeExtended){
    if(typeExtended){
      const type = Types.findOne({_id: typeExtended});
      if(type && type.sub && _.isArray(type.sub)){
        SimLog.findIn(type.sub, SystemFields.getListOfObjectFields());
        return Types.find({_id: {$in: type.sub}, as: {$in: SystemFields.getListOfObjectFields()}, ro: {$ne: true}}).fetch();
      }
    }
  },
  extendCallback: function(){
    const typeExtended = Template.instance().typeExtended;
    return function(typeId){
      if(typeExtended.get() == typeId){
        typeExtended.set(null);
      }else{
        typeExtended.set(typeId);
      }
    };
  }
});

Template.dataImportTypeSelectCardPiles.events({
  'click .event_nextTypes': cardStackSlideNextTypes,
  'click .event_previousTypes': cardStackSlidePreviousTypes
});

Template.dataImportTypeSelectCardStack.helpers({
  hasSelectedChild: function(selectedId, typeId){
    const selected = Types.findOne(selectedId);
    return selected && selected.prts && !!~selected.prts.indexOf(typeId);
  }
});

Template.dataImportTypeSelectCardStack.events({
  'click .event_extendType': function(event, template){
    stopEvent(event, template, this);
    template.data.extend(template.data.type._id);
  },
  'click .event_selectData': function(event, template){
    stopEvent(event, template, this);

    if (template.data.dataImport.typeId != template.data.type._id) {
      resetInputConfig(template.data.type._id, true);
      Router.go(`/a/${template.data.app.urlid}/type/${template.data.type._id}/import/`);
    }
  }
});

Template.dataImportTypeCardStackCreateNew.events({
  'click .event_editTypePopup': async function(event, template){
    stopEvent(event, template, this);
    const appInfo = new ReactiveVar(template.data);
    template.autorun(()=>{ appInfo.set(Template.currentData().app) });
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.selectType, {data: ()=>{
      return {
        app: appInfo.get(),
        type: Import.get().newType,
        import: Import,
        event: "preSelectNewObject",
      };
    }, width: "medium"});
  },
  'blur/change/input .event_changeNewNameType': _.throttle(function(event, template){
    stopEvent(event, template, this);
    Import.setInObject({newType:
      {
        as: Import.getFromObject("newType").as,
        name: null,
        appId: null,
        orgId: null,
      }
    });
  }, 500),
  'submit .event_createType': function(event, template){
    stopEvent(event, template, this);
    resetInputConfig(null, true); // remove old type and reset config for later settings
    Import.setInObject({newType:
      {
        as: Import.getFromObject("newType").as,
        name: event.target.typeName.value,
        appId: template.data.app._id,
        orgId: template.data.app.orgId,
      }
    });
    Router.go(`/a/${template.data.app.urlid}/import`);
  }
});

function quotaUseFromSettings(dataImport, preview){
  if(dataImport && preview && preview.data){
    const newUse = Math.round( // estimated number of rows in the file (based on file size and number of row parsed -> see below)
      (dataImport.file && dataImport.file.size || dataImport.content && dataImport.content.length || 0) // get size of file or size of content in chars
      / (Papa.unparse(preview.data).length / Math.min(preview.data.length, dataImport.previewSize))  // **estimated size of a row** -> by re-building an unparsed structure and dividing its size by the number of rows parsed
    );
    return (preview.data.length < dataImport.previewSize)? newUse : Number(newUse.toPrecision((newUse>1000)?Math.max((""+newUse).length-2,1):1));
  }else return 0;
}

function getPreviewResults(){ return PreviewResults.get();}
function getColumn(csvName){ return ColumnMap.getFromObject(csvName) || null; }
function getTitles(results){
  return (results && results.meta && results.meta.fields)
  || (results && results.data && results.data[0] && results.data[0].length > 0 && Array.from(Array(results.data[0].length), (e,i)=>i))
  || [];
}


Template.importDataSettings.onCreated(function(){
  const template = this;
  template.showOptions = new ReactiveVar(false);

  template.autorun(async () => {
    const importData = Import.get();
    if(!importData.complete) await parseImport(importData.previewSize);
  });

  template.columnsDefs = new ReactiveVar([]);
  template.autorun(async (computation) => {
    const titles = getTitles(PreviewResults.get());
    const results = new Array(titles.length);
    for (let i = 0; i < titles.length; i++) {
      results[i] = await buildColumnDefinition(template.data.app, titles[i]) || {source: titles[i]};
    }
    template.columnsDefs.set(results)
  });
});

Template.importDataSettings.helpers({
  getPreviewResults,
  getColumn,
  isParsing,
  getErrors(){ return ImportErrors.get();},
  quotaUseFromSettings,
  additionalQuota(dataImport, newQuotaUse){
    const typeSize = Quotas.typeTheoreticalQuotaUse(dataImport.typeId) + _.keys(dataImport.newSub).length
    if(dataImport && dataImport.typeId){
      const type = Types.findOne(dataImport.typeId, {fields: {quotaUse: 1, sub: 1}});
      if(type && type.quotaUse > 0 && !(_.isNull(type.sub) || _.isUndefined(type.sub))){
        return ((newQuotaUse + type.quotaUse) * typeSize) - (type.quotaUse * type.sub.length)
      }
    }
    return newQuotaUse * typeSize;
  },
  importableSubTypes(type){
    if(type && type.sub && _.isArray(type.sub)){
      SimLog.findIn(type.sub, SystemFields.getListOfImportableFields());
      return Types.find({_id: {$in: type.sub}, as: {$in: SystemFields.getListOfImportableFields()}}).fetch();
    }
  },
  valueIsSelected(currValue, itemValue){
    return {
      value: currValue,
      selected: currValue == itemValue,
    }
  },
  badDelimiters(){
    return Papa.BAD_DELIMITERS;
  },
  columnMapKeys(){
    return _.keys(ColumnMap.get());
  },

});

Template.importDataSettings.events({
  'click .event_loadMore': function(event, template){
    stopEvent(event, template, this);
    Import.setInObject({previewSize: template.data.dataImport.previewSize + PREVIEWSTEP});
  },
  'click .event_showOptions': function(event, template){
    stopEvent(event, template, this);
    template.showOptions.toggle();
  },
  'click .event_createAllFields': function(event, template){
    stopEvent(event, template, this);
    const newSub = Import.getFromObject("newSub") || {};
    const results = getPreviewResults();
    ((results && results.meta && results.meta.fields && results.meta.fields.length > 0)? getTitles(results): Array.from(Array(results.data[0].length), (e,i)=>i+1)).forEach((title)=>{
      if(!ColumnMap.getFromObject(title) && !(newSub[title])){
        newSub[title] = {
          name: s.humanize(title),
          as: "text",
        }
      }
    });
    Import.setInObject({newSub});
  },
  'click .event_clearFields': function(event, template){
    stopEvent(event, template, this);
    PreviewResults.set(null); // reset results cache so that columns are re-processed when changing header settings
    ColumnMap.set({}); // reset column map as well as the titles change
    columnsDefinitions = null;
    Import.deleteInObject("newSub");
  },
  'click .event_clearCreatedFields': function(event, template){
    stopEvent(event, template, this);
    Import.deleteInObject("newSub");
  },
  'click .event_toggleUseHeader': function(event, template){
    stopEvent(event, template, this);
    PreviewResults.set(null); // reset results cache so that columns are re-processed when changing header settings
    ColumnMap.set({}); // reset column map as well as the titles change
    columnsDefinitions = null;
    Import.toggleInObject("header");
  },
  'blur/change/input .event_changeDelimiter': async function(event, template){
    stopEvent(event, template, this);
    const value = event.target.value;
    if(!~Papa.BAD_DELIMITERS.indexOf(value) && value.length <= 1){
      Import.setInObject({"delimiter": value});
    }else{
      const {default: toastr} = await import('/imports/tools/client/toastr.js');
      toastr.warning("Character is not possible to use as delimiter","Wrong delimiter");
    }
  },
  'change .event_changeNewLine': function(event, template){
    stopEvent(event, template, this);
    Import.setInObject({"newline": event.target.value || ""});
  },
  'click .event_useTab': function(event, template){
    stopEvent(event, template, this);
    Import.setInObject({"delimiter": '\t'});
  },
  'blur/change/input .event_changeQuote': function(event, template){
    stopEvent(event, template, this);
    Import.setInObject({"quoteChar": event.target.value});
  },
  'change .event_changeEncoding': function(event, template){
    stopEvent(event, template, this);
    Import.setInObject({"encoding": event.target.value || ""});
  },
  'blur/change/input .event_changeCommentPrefix': function(event, template){
    stopEvent(event, template, this);
    Import.setInObject({"comments": event.target.value || false});
  },
  'click .event_toggleDeduplication': function(event, template){
    stopEvent(event, template, this);
    Import.toggleInObject("deduplicate");
  },

});

Template.importParentSelection.events({
  'click .event_selectParentRecord': async function(event, template){
    stopEvent(event, template, this);
    const set = (Import.getFromObject('parentColumn') == template.data.title) ? {parentColumn: null}: {};
    set.parentId = await selectRecords({
      appId : template.data.app._id,
      typeId: template.data.type.prts[template.data.type.prts.length-1],
      message: '<i class="fas fa-info-circle fa-lg"></i> ' + Locale.translate('app_import_use_as_parent'),
      selected: template.data.dataImport.parentId,
    })
    Import.setInObject(set);
  }
});


Template.importTableSelection.helpers({
  getImportableColumn: function(importableSubTypes, column){
    return _.findWhere(importableSubTypes, {_id: column});
  }
});

Template.importTableSelection.events({
  'click .event_selectTypeTo': async function(event, template){
    stopEvent(event, template, this);
    const reactiveContext = new ReactiveVar(template.data);
    const computation = template.autorun(()=>{ reactiveContext.set(Template.currentData())}); //TODO stop tracker using computation when event is done being processed
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.columnSelectionPopup, {
      data: ()=>{
        const context = reactiveContext.get();
        return {
          typeId: context.typeId,
          type: context.type,
          title:  context.title,
          dataImport: context.dataImport,
          importableSubTypes: context.importableSubTypes,
        };
      }, width: "xsmall"
    });
  },
  'click .event_openSettings': async function(event, template){
    stopEvent(event, template, this);
    await import('/imports/data/input/client/migration/migrationParams.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    const popup = await Popups.template(Template.migrationParams, {
      data: {
        app: template.data.app,
        column: template.data.column,
        // typeId: template.data.typeId,
        title:  template.data.title,
        // dataImport: template.data.dataImport,
        // importableSubTypes: template.data.importableSubTypes,
        update: (settings)=>{
          popup.close();
          const colDefs = template.data.columnsDefs.get();
          for (let i = 0; i < colDefs.length; i++) {
            // console.log("SET SETTINGS", i, colDefs[i].source == template.data.column.source, colDefs[i].source, template.data.column.source, settings);
            if(colDefs[i].source == template.data.column.source){
              colDefs[i].converterOptions = settings;
              // console.log("setting set", colDefs[i].source.converterOptions);
              break; // typically, only one column is updated at a time, they don't repeat, no need to keep going around
            }
          }
          // console.log("UPDATE SETTINGS", {columnsDefs: template.data.columnsDefs.get(), column: template.data.column, settings, colDefs});
          template.data.columnsDefs.set(colDefs);
        }
      }, width: "xsmall"
    });
  },
});

Template.columnSelectionPopup.events({
  'click .event_selectValue': function(event, template){
    stopEvent(event, template, this);
    const selectedId = this.selectType && this.selectType._id;
    if(selectedId){
      // remove other columns imported to this type already
      _.keys(ColumnMap.get()).forEach((col)=>{
        if(ColumnMap.getFromObject(col) == selectedId){
          ColumnMap.setInObject({[col]: null});
        }
      });
      // add the type where the data should be imported in
      ColumnMap.setInObject({[template.data.title]: selectedId});
    }else{
      ColumnMap.setInObject({[template.data.title]: null});
    }

    // reset creation of field in case it was the previous setting
    const newSub = Import.getFromObject("newSub") || {};
    if(newSub[template.data.title]){
      delete newSub[template.data.title];
      Import.setInObject({newSub});
    }

    // clean up importing as parent id if it was set before
    if(Import.getFromObject('parentColumn') == template.data.title)
      Import.setInObject({parentColumn: null});

    template.data.close();
  },
  'click .event_selectAsParent': function(event, template){
    stopEvent(event, template, this);
    ColumnMap.setInObject({[template.data.title]: null});

    // reset creation of field in case it was the previous setting
    const newSub = Import.getFromObject("newSub") || {};
    if(newSub[template.data.title]){
      delete newSub[template.data.title];
      Import.setInObject({newSub});
    }

    Import.setInObject({parentColumn: template.data.title});

    template.data.close();
  },
  'click .event_selectCreateNew': async function(event, template){
    stopEvent(event, template, this);
    template.data.close();
    // clean up importing
    ColumnMap.setInObject({[template.data.title]: null});

    // clean up importing as parent id if it was set before
    if(Import.getFromObject('parentColumn') == template.data.title)
      Import.setInObject({parentColumn: null});

    const appInfo = new ReactiveVar(template.data);
    template.autorun(()=>{ appInfo.set(Template.currentData().app) });
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.selectType, {data: ()=>{
      return {
        app: appInfo.get(),
        type: Import.get().newType,
        import: Import,
        fieldName: template.data.title,
        event: "preSelectNewField",
      };
    }, width: "medium"});
  },
});

Template.importDataProceed.helpers({
  getPreviewResults,
  quotaUseFromSettings,
  countImported: function(){ return Imported.get();},
  countRead: function(){ return IsRead.get(); },
});

Template.importDataProceed.events({
  'click .event_importData': async function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_importData");
    const prevButtonContent = deactivatebutton(button);
    await parseImport();
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_cancelImport': cancelEvent,
  'click .event_resetImport': function(event, template){
    stopEvent(event, template, this);
    resetInputConfig(Router.getParam('typeId'))
  },
  'click .event_abortImport': function(event, template){
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('app_import_abort_text'),
      title: Locale.translate('app_import_abort_title'),
      cancelText: Locale.translate('app_import_continue'),
      okText: Locale.translate('app_import_abort'),
      success: false // whether the button should be green or red
    }, (valid)=>{
      if(valid){
        Import.setInObject({abort: true});
        // Meteor.setTimeout(()=>{
        //   resetInputConfig(Router.getParam('typeId'));
        // }, 5000);
      }
    });
  }
});
