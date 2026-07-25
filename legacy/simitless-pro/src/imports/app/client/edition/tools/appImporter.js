import { Meteor } from 'meteor/meteor';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { DottedFields } from '/imports/tools/dottedFields.js';
import './appEditImportConfig.js';
import delay from '/imports/tools/delay.js';
import JSZip from 'jszip';
import { SystemFields } from '/imports/tools/systemfields.js';
import { dbSchema } from '/imports/database/dbschema.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import { loadAppDataForImport, importAppFromArchive } from 'imports/app/client/edition/tools/appImporter.js';

//console.log("LOAD appImporter.js");

export function loadAppDataForImport(app, button){
  console.log("loadAppDataForImport", app, button);
  if (window.FileReader) { // Check for the various File API support.
    const prevButtonContent = !!button && deactivatebutton(button);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.simitless.zip';
    input.onchange = async (e) => {
      console.log("file loading", e);
       try{
         const zip = await JSZip.loadAsync(e.target.files[0]);
          console.log("zip file", zip);
          const structure = JSON.parse(await zip.files['structure.json'].async('text'));
          const meta = structure.meta;
          delete structure.meta;
          structure.data = {};

          const fileNames = _.keys(zip.files)
          for (let fileName of fileNames) {
            if(fileName.startsWith('data/') && fileName.endsWith('.json')){
              structure.data[fileName.replace('data/', '').replace('.json','')] = JSON.parse( await zip.files[fileName].async('text'));
            }
          }
          // reorganize types for easier finding later
          const types = structure.types;
          structure.types = {};
          for (let i = 0; i < types.length; i++) {
            structure.types[types[i]._id] = types[i];
          }
          const { Popups } = await import('/imports/tools/client/popups/');
          await Popups.template(Template.appEditImportConfig, {data: {
            app,
            meta,
            structure,
            files: zip.files,
          }, width: 'medium'});
       }catch(error){
         processError(error, 584);
       }
    }
    input.click();
    Meteor.setTimeout(()=>{
      !!button && reactivatebutton(button, prevButtonContent);
    }, 1000);
  } else {
    toastr.error(Locale.translate('not_supported'));
  }
}

function filteredFields(obj, dbFields){
  const model = {};
  _.difference(dbFields.Single, _.union(dbFields.hasIds, dbFields.importOmit) || []).map((field)=>{
    if(DottedFields.has(obj, field)){
      model[field] = DottedFields.get(obj, field);
    }
  });
  return model;
}


const INSERT_DATA_BUFFER_SIZE = 50;


export async function importAppFromArchive(app, meta, structure, files, progress, status){
  console.log('importAppFromArchive', app, meta, structure, files);
  const handle = Meteor.lockClosing();
  try{
    let progressCount = 0;
    let totalSteps = _.keys(structure).length * _.keys(structure.types).length; // very rough approximation
    const incProgress = ()=>{ progress.set(Math.min(99,Math.floor((++progressCount)*100/totalSteps))); };
    const wsId = app.orgId;

    if(structure.application){
      var idsub = {[structure.application._id]: app._id}; // keep track of id substitutions
      var trackMissing = [];

      console.log("importContext", {th: this});

      /////////////////////////////// local utility functions ////////////////////
      var convertId = (id)=>{ console.log("convertId", {id, idsub}); return id && id.length == 17 && ((idsub.hasOwnProperty(id) && idsub[id]) || (trackMissing.push(id) && id)) || id}}; // return the id if missing. it may still be used
      var addId = (oldId, newId)=>{ console.log("addId", {th: this, idsub, trackMissing, oldId, newId}); if(!idsub[oldId]) idsub[oldId] = newId; };
      var deleteId = (id)=>{ if(idsub[id]) delete idsub[id];}
      // conversion functions
      var convertArrayOfIds = (arrayOfIds) => {
        for (let j = 0; j < arrayOfIds.length; j++) {
          if(arrayOfIds[j]){
            arrayOfIds[j] = convertId(arrayOfIds[j]); // find the corresponding type to the type model
          }
        }
        return arrayOfIds;
      };
      // converting the ids on a shallow copy of the config structure. This in effect destroys the source but as we don't re-use it later, that should be fine.
      var convertArrayOfObjects = (arrayOfIds, field) => {
        for (let j = 0; j < arrayOfIds.length; j++) {
          if(arrayOfIds[j][field]){// if this filter node contains a reference to a type (model)
            arrayOfIds[j][field] = convertId(arrayOfIds[j][field]); // find the corresponding type to the type model
          }
        }
        return arrayOfIds;
      };

      const convertDeep = (object)=>{
        if(_.isArray(object)){
          const newArray = [];
          for (let va of object) {
             newArray.push(convertDeep(va));
          }
          return newArray;
        }else if(_.isObject(object)){ // step in the object and convert all
          const newObject = {};
          for (let key in object) {
            if (object.hasOwnProperty(key)) {
              newObject[key] = convertDeep(object[key]);
            }
          }
          return newObject;
        }else if(_.isString(object) && object.length == 17){ // likely an id
          return convertId(object);
        }else return object; // another value
      };

      ////////////////////////// end of functions definitions //////////////////////////

      const [fields, settings] = _.unzip(_.pairs(filteredFields(structure.application, dbSchema.APPLICATION)));
      //TODO if no app, create it.
      if(fields.length > 0){
        status.set("Importing app settings");
        console.log("Import app settings", fields, settings);
        await Meteor.callWithLockAsync("updateSetting", "application", app._id, fields, settings);
        incProgress();
        await delay(50); // rate limit is 25 per second (~40ms)
      }

      if(structure.application.datatypes){
        const langs = _.union(app.lang && [app.lang] || [], app.langs || [], structure.application.lang && [structure.application.lang] || [], structure.application.langs || []);
        console.log("langs", langs, dbSchema.TYPE.i18n);

        const processQueue = [], lastProcessings = [];

        // create recursive type function
        const recursivelyAddTypes = async ({appId, datamodelIds, parentId}) => {
          for (let datamodelId of datamodelIds) {
            const datamodel = structure.types[datamodelId];
            if(datamodel){
              const newTypeFields = filteredFields(datamodel, dbSchema.TYPE);
              if(_.keys(newTypeFields).length > 0){
                newTypeFields.modelOn = settings.push(datamodelId);
                newTypeFields.orgId = wsId;
                newTypeFields.appId = appId;

                // if type is link, set it as a text for placeholder. Then modify as link once all types have been added
                newTypeFields.as = SystemFields.isFieldType(datamodel.as,"link") && 'text' || datamodel.as;

                // internationalized fields
                for (let l = 0; l < langs.length; l++) {
                  for (let n = 0; n < dbSchema.TYPE.i18n.length; n++) {
                    const df = 'i18n.'+langs[l]+'.'+dbSchema.TYPE.i18n[n];
                    const vl = DottedFields.get(datamodel, df);
                    console.log("i18n field", df, vl);
                    if(vl) DottedFields.set(newTypeFields, df, vl); //[dbSchema.TYPE.i18n[n]] = vl;
                  }
                }


                status.set("Importing type "+Locale.field(datamodel, 'name', app));
                newTypeFields.preventAutoFields = true;
                console.log("IMPORT TYPE", parentId, null, datamodel.as, newTypeFields);
                const newTypeId = await Meteor.callWithLockAsync("createType", parentId, null, datamodel.as, newTypeFields);
                addId(datamodelId, newTypeId);
                incProgress();
                await delay(50);

                processQueue.push(async ()=>{

                  // add the autofields links as we ignored them earlier when creating types
                  const typeDetails = SystemFields.getFieldType(datamodel.as);
                  if (typeDetails.autofields && typeDetails.autofields.length > 0){
                    const setAutoField = {};
                    for (let autoTypeTemplate of typeDetails.autofields) {
                      if(datamodel.auto && datamodel.auto[autoTypeTemplate.auto]){
                        Meteor.callWithLock("changeAutoField", newTypeId, autoTypeTemplate.auto, convertId(datamodel.auto[autoTypeTemplate.auto]));
                      }
                    }
                  }

                  // at the end of the entire type creation process conversions as now all the data types exist
                  if(SystemFields.isFieldType(datamodel.as,"link")){ // if this field is a link
                    const linktypeId = convertId(datamodel.link);
                    if(linktypeId && linktypeId != datamodel.link){
                      status.set('Linking type \"'+Locale.field(datamodel, 'name', app)+'\".');
                      await Meteor.callWithLockAsync("changeTypeDisplayAs", newTypeId, datamodel.as, linktypeId); // use method to make sure backlink is created
                      await delay(50);
                    }else{
                      status.set('<span class="text-danger">Data type for linking was not found found. Ignoring link \"'+Locale.field(datamodel, 'name', app)+'\". </span>');
                      await Meteor.callWithLockAsync("deleteType", newTypeId, processErrorLoc(642));
                      deleteId(datamodelId);
                      incProgress();
                      await delay(50);
                      console.warn("Error linking type, link deleted.", Locale.field(datamodel, 'name', app), datamodel);
                      return; // no need to continue post processing for this type as it got deleted now.
                    }
                  }

                  // now add converted formulas
                  const newTypeSet = {};
                  // if formula, transpose
                  if(datamodel.calc) newTypeSet.calc = datamodel.calc;
                  if(datamodel.initcalc) newTypeSet.initcalc = datamodel.initcalc;
                  if(datamodel.manualcalc) newTypeSet.manualcalc = datamodel.manualcalc;
                  if(datamodel.formula && datamodel.formula.length > 0){ // model with calculation
                    newTypeSet.formula = convertArrayOfObjects(datamodel.formula, "typeId"); // save directly in the db, those are new types, no need to trigger calculation and all. There should be no data at that point
                  }

                  if(datamodel.constFilt) newTypeSet.constFilt = convertArrayOfObjects(datamodel.constFilt, "type");
                  if(datamodel.reqFilt) newTypeSet.reqFilt = convertArrayOfObjects(datamodel.reqFilt, "type");
                  if(datamodel.valFilt){
                    const valFilt = datamodel.valFilt;
                    for (let k = 0; k < valFilt.length; k++) {
                      if(valFilt[k].constFilt) valFilt[k].constFilt = convertArrayOfObjects(valFilt[k].constFilt, "type");
                      if(valFilt[k].reqFilt) valFilt[k].reqFilt = convertArrayOfObjects(valFilt[k].reqFilt, "type");
                    }
                    newTypeSet.valFilt = valFilt;
                  }


                  if(datamodel.displ) newTypeSet.displ = convertArrayOfIds(datamodel.displ); //if display value, transpose
                  if(datamodel.displc) newTypeSet.displc = convertId(datamodel.displc); //if display color, transpose
                  if(datamodel.direct) newTypeSet.direct = convertArrayOfIds(datamodel.direct);//if direct access values, transpose

                  const [ntfields, ntsettings] = _.unzip(_.pairs(newTypeSet));
                  if(ntfields && ntfields.length > 0){
                    status.set('Adding constraints to type \"'+Locale.field(datamodel, 'name', app)+'\".');
                    await Meteor.callWithLockAsync("updateSetting", "type", newTypeId, ntfields, ntsettings);
                    incProgress();
                    await delay(50); // rate limit is 25 per second (~40ms)
                  }


                  if(SystemFields.isFieldType(datamodel.as, "object") && datamodel.sub && datamodel.sub.length > 0){
                    // saved search
                    if(structure.dataPerspectives && structure.dataPerspectives[datamodel._id] && structure.dataPerspectives[datamodel._id].length > 0){
                      for (let i = 0; i < structure.dataPerspectives[datamodel._id].length; i++) {
                        const modelSearch = structure.dataPerspectives[datamodel._id][i];
                        status.set('Adding saved search for \"'+Locale.field(datamodel, 'name', app)+'\", \"'+modelSearch.name+'\".');
                        await Meteor.callWithLockAsync("savePerspective", {
                          name: modelSearch.name,
                          // skip: modelSearch.skip,
                          limit: modelSearch.limit,
                          sort: modelSearch.sort && modelSearch.sort.length > 0 && modelSearch.sort.map((s)=>{ return [convertId(s[0]),s[1]];}) || null,
                          text: modelSearch.text,
                          filter: modelSearch.filter && modelSearch.filter.length > 0 && modelSearch.filter.map((f)=>{
                            return {
                              id: f.id,
                              op: f.op,
                              sub: f.sub,
                              type: convertId(f.type),
                              val: f.val,
                            };
                          }) || [],
                          columns: convertArrayOfIds(modelSearch.columns),
                          typeId: convertId(modelSearch.typeId),
                          appId: appId,
                        });
                        incProgress();
                        await delay(50);
                      }
                    }

                    // transform models
                    if(structure.transformModels && structure.transformModels[datamodel._id] && structure.transformModels[datamodel._id].length > 0){
                      const tags = {};
                      for (let j = 0; j < datamodel.sub.length; i++) {
                        const subTypeId = datamodel.sub[j];
                        tags["{#type:"+subTypeId+"#}"] = "{#type:"+convertId(subTypeId)+"#}";
                      }

                      for (let k = 0; k < structure.transformModels[datamodel._id].length; i++) {
                        const modelTransform = structure.transformModels[datamodel._id][k]
                        status.set('Adding saved search for \"'+Locale.field(datamodel, 'name', app)+'\", \"'+modelTransform.name+'\".');
                        await Meteor.callWithLockAsync("saveTransformModel", {
                          name: modelTransform.name,
                          typeId: convertId(modelTransform.typeId),
                          appId: appId,
                          printable: modelTransform.printable,
                          pdfable: modelTransform.pdfable,
                          basicable: modelTransform.basicable,
                          rich: modelTransform.rich,
                          content: modelTransform.content.replace(new RegExp(Object.keys(tags).join("|"),"gi"), tg => tags[tg]),
                        });
                        incProgress();
                        await delay(50);
                      }
                    }

                    // then trigger adding the actual data records at the end, but only for main types
                    if(structure.data[datamodel._id] && structure.data[datamodel._id].length > 0 && !(datamodel.prts && datamodel.prts.length > 0)){
                      processQueue.push(async ()=>{
                        await importDataInAppRecursive(newTypeId, datamodel, /*parentDataId*/ null, /*parentDisplay*/ null, structure.data[datamodel._id]);
                      });
                    }
                  }
                  // end of post-processing function
                });
                if(datamodel.sub && datamodel.sub.length > 0){
                  await recursivelyAddTypes({appId, datamodelIds: datamodel.sub, parentId: newTypeId});
                }
              }
            }
          }
        }// recursivelyAddTypes

        const importDataInAppRecursive = async (dataTypeId, dataTypeModel, parentDataId, parentDisplay, dataItems) => {
          console.log("import Data", {dataTypeId, dataTypeModel});
          let buffer = [];
          let bufferCount = 0;
          let bufferModelIds = []; //ids of model data to establish conversion

          console.log("INSERT DATA", dataTypeId, dataItems);

          const numDataItems = dataItems.length;

          for (let di = 0; di < numDataItems; di++) {
            const modelItem = dataItems[di];
            const dataItem = {};

            for (let dj = 0; dj < dataTypeModel.sub.length; dj++) {
              const subType = structure.types[dataTypeModel.sub[dj]];
              if(SystemFields.canHaveAValue(subType.as)){ // input, select, link, file
                if(SystemFields.isFieldType(subType.as, 'link')){
                  // if link, keep track and convert ID of link in postProcessing
                  lastProcessings.push(async ()=>{ // update data records after all data has been created
                    const oldlink = modelItem[subType._id], newLink = convertId(modelItem[subType._id]);
                    if(oldlink != newLink){
                      status.set('Linking data \"'+Locale.field(subType, 'name', app)+'\".');
                      console.log("Linking data", {dataTypeId, modelItemId: modelItem._id, convertedModelItemId: convertId(modelItem._id), subTypeId:  convertId(subType._id), newLink});
                      await Meteor.callWithLockAsync('updateDataOnServer', dataTypeId, convertId(modelItem._id), convertId(subType._id), newLink);
                      incProgress();
                      await delay(50);
                    }
                  });
                }else if(SystemFields.isFieldType(subType.as, 'file')){
                  console.log("ADD FILE TO AWS", {subType, modelItemField: modelItem[subType._id], structure});
                  // if file, upload file to AWS
                  //TODO
                }else{ // all other data types that are not objects
                  dataItem[convertId(subType._id)] = modelItem[subType._id];
                }
              }else if(SystemFields.isFieldType(subType.as, 'object')){ // objects
                // add sub-objects

                if(structure.data[subType._id] && structure.data[subType._id].length > 0){
                  const childrenRecords = _.filter(structure.data[subType._id], (dataItem)=>{
                    return (dataItem.prts && (dataItem.prts.length > 0) && (dataItem.prts[dataItem.prts.length -1] == modelItem._id)) || false;
                  });
                  if(childrenRecords && childrenRecords.length > 0){
                    console.log("ADD CHILDREN RECORDS", childrenRecords);
                    processQueue.push(async ()=>{
                      await importDataInAppRecursive(convertId(subType._id), subType, convertId(modelItem._id), modelItem.displ, childrenRecords);
                    });
                  }
                }
              }else{
                console.error("field type should have been found now... CHECK ON THIS ERROR !");
              }
            }

            if(_.keys(dataItem).length > 0){
              bufferModelIds.push(modelItem._id);
              buffer.push(dataItem);

              if(buffer.length > 0 && (buffer.length == INSERT_DATA_BUFFER_SIZE || di == numDataItems - 1)){ // buffer reached or last item
                bufferCount += buffer.length;
                console.log("buffer ready", {
                  dataTypeModel, dataTypeId, buffer,
                  bufferLength: buffer.length, max: INSERT_DATA_BUFFER_SIZE, bufferReady: buffer.length == INSERT_DATA_BUFFER_SIZE,
                  index: di, total: numDataItems - 1, allDataReady: di == numDataItems - 1,
                });
                status.set('Inserting data in database for \"'+Locale.field(dataTypeModel, 'name', app)+'\". '+bufferCount+'/'+numDataItems+(parentDisplay?' for '+parentDisplay:'')+'.');
                const newDataIds = _.ensureArray(await Meteor.callWithLockAsync("insertNewDataOnServer",
                  parentDataId || null,
                  dataTypeId,
                  buffer,
                  {noSubCreation: true, isImport: true} // avoid panel to be created as we import it after
                ));
                incProgress();
                await delay(50);

                // save id correspondance
                console.log("ADD DATA ID", bufferModelIds, newDataIds);
                for (let k = 0; k < bufferModelIds.length; k++) {
                  addId(bufferModelIds[k], newDataIds[k]);
                }

                // clean up for the next round
                buffer = []; bufferModelIds = [];
              }
            }
          }
        } // end of importDataInAppRecursive

        await recursivelyAddTypes({
          appId: app._id,
          datamodelIds: structure.application.datatypes,
          parentId: null
        });

        // process type linking, data import, type-dependant data
        if(processQueue.length > 0){
          for (let i = 0; i < processQueue.length; i++) {
            await processQueue[i]();
          }
        }

        // process data linking finally (everything else should be done already)
        if(lastProcessings.length > 0){
          for (let i = 0; i < lastProcessings.length; i++) {
            await lastProcessings[i]();
          }
        }
      }
      ////// type adding done,



      // convertId
      // convertArrayOfIds
      // convertArrayOfObjects



      // then the graphics data
      // structure.graphs
      // structure.graphSeries
      // structure.dashboards

      // then the object data
      // structure.workflows
      // structure.workflowSteps
      // structure.workflowRun

      // then the commercial data (landing page, products)
      // structure.landings
      // structure.products

      // now other app Settings (omited app settings that use types Ids)
      // dbSchema.APPLICATION.hasIds
      // ["datatypes", "view", "dashboards", "products"],


      status.set("Completing app settings");
      // view contains -> id code dashId typeId dataId hideTypes noMod noLegal views
      console.log("Completing app settings");
      if(structure.application && structure.application.view){

        const viewSettings = convertDeep(structure.application.view);
        status.set('Update app view settings');
        await Meteor.callWithLockAsync("updateSetting", "application", app._id, "view", viewSettings);
        incProgress();
        await delay(50); // rate limit is 25 per second (~40ms)
      }
      // TODO add app icon
      console.log("TODO import app icon", structure);

      console.log("IDS not found in conversion : "+ trackMissing.join(', ') || 'none :-D');


      const datatypes = convertArrayOfIds(structure.application.datatypes)
      return (datatypes && datatypes.length > 0 && datatypes) || [];


  }catch(error){
    console.error("an error occured, last status", status.get());
    processError(error,584);
  }finally{
    await delay(1000);
    if(progress) progress.set(100);
    Meteor.unlockClosing(handle);
  }

}
