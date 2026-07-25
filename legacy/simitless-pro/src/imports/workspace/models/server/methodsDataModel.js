import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { UpdateFunctions } from '/imports/tools/methodsUpdate.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { GlobalValues } from '/imports/database/collections/globalValues.js';
import { SyncedCron } from 'meteor/littledata:synced-cron';
import { Quotas } from '/imports/tools/quotas/';
import { CurrenciesConfig } from '/imports/tools/currenciesConfig.js';
import { dbSchema } from '/imports/database/dbschema.js';
// import { promisify } from '/imports/tools/promisify.js';
import {check, Match} from '/imports/security/extendCheck.js';


function convertId(correspondanceTable, modelId, conserveMissing){
  if(_.isArray(modelId)){
    const swapped = new Array(modelId.length);
    for(let i = 0; i< modelId.length; i++){
      const result = _.find(correspondanceTable, function(correspondance){ return correspondance[0] == modelId[i]; })
      if(result) swapped[i] = result[1];
      if((!result || !swapped[i]) && conserveMissing) swapped[i] = modelId[i];
    }
    return swapped;
  }else{
    const result = _.find(correspondanceTable, function(correspondance){ return correspondance[0] == modelId; });
    if(result) return result[1];
    else return null;
  }
}

function processQuotaCalc({field, currentUse, billing, newBilling, modelEstimate, estimatedPlanQuantity}){
  const need = currentUse + modelEstimate;
  if(newBilling && newBilling > need){return newBilling;}
  else if(billing && billing > need){return billing;}
  else if(estimatedPlanQuantity >= need){return estimatedPlanQuantity;}
  else{ return need;}
  // else{return 0;}
}

//this one is only executed on the server as there is a lot of data from db needed
Meteor.methods({
  createAppFromModel: async function(wsId, appId, appModelId){
    SimLog.path({wsId, appId, appModelId});
    check(wsId, Match.DocumentId);
    check(appId, Match.DocumentId);
    check(appModelId, Match.DocumentId);

    const appModel = Applications.findOne({_id: appModelId});
    check(appModel, Object);

    //copy types
    const inserted = await Meteor.call("recursiveInsertTypes", {wsId, appId, dataModelId: appModel.datatypes});
    //copy graphs (but not static data content, these are ignored, as there's no data at the creation time)
    inserted.correspondanceGraphs = [];
    Graphs.find({appId: appModelId}).forEach((graph)=>{
      const sort = new Array(graph && graph.sort && graph.sort.length || 0);
      if(graph && graph.sort){
        for(let i = 0; i< graph.sort.length; i++){
          sort[i] = [convertId(inserted.correspondanceTable, graph.sort[i][0], true), graph.sort[i][1]];
        }
      }

      const filter = new Array(graph && graph.filter && graph.filter.length || 0);
      if(graph && graph.filter){
        for(let i = 0; i< graph.filter.length; i++){
          filter[i] = graph.filter[i];
          if(filter[i].type)
          filter[i].type = convertId(inserted.correspondanceTable, filter[i].type, true);
        }
      }

      const newGraph = {
        title: graph.title,
        columns: convertId(inserted.correspondanceTable, graph.columns, true),
        appId,
        orgId: wsId,
        graphType: graph.graphType,
        axes: graph.axes,
        filter,
        limit: graph.limit,
        skip: graph.skip,
        sort,
        typeId: convertId(inserted.correspondanceTable, graph.typeId),
      };
      if(graph.parentId) newGraph.parentId = graph.parentId;

      inserted.correspondanceGraphs.push([graph._id, Meteor.call("createGraph", newGraph)]);

      // add all dynamic graph series
      GraphSeries.find({graphId: graph._id, cache: 'dynamic'}).forEach((graphseries)=>{

        const src = new Array(graphseries && graphseries.src && graphseries.src.length || 0);
        if(graphseries && graphseries.src){
          const keys = _.keys(graphseries.src);
          for(let i = 0; i< keys.length; i++){
            src[keys[i]] = convertId(inserted.correspondanceTable, graphseries.src[keys[i]], true);
          }
        }

        Meteor.call("createGraphSerie", {
          graphId: graphseries.graphId,
          appId: appId,
          orgId: wsId,
          key: graphseries.key,
          cache: 'dynamic', // whatever the type, we only pass on dynamic series
          src: src,
        });
      });
    });

    //copy dashboards
    inserted.correspondanceDashboards = [];
    Dashboards.find({appId: appModelId}).forEach((dash)=>{
      inserted.correspondanceDashboards.push([dash._id,
        Meteor.call("createDash", {
          graphs: convertId(inserted.correspondanceGraphs, dash.graphs),
          appId: appId,
          orgId: wsId,
          name: dash.name,
        })
      ]);
    });

    //TODO workflows COPY

    //add app settings (view, viewOptions, etc...)
    const appView = {code: appModel.view.code};
    if(appModel.view.typeId) appView.typeId = convertId(inserted.correspondanceTable, appModel.view.typeId);
    if(appModel.view.dashId) appView.dashId = convertId(inserted.correspondanceDashboards, appModel.view.dashId);
    if(appModel.view.views){
      appView.views = [];
      for(let i=0; i<appModel.view.views.length; i++){
        const modelView = appModel.view.views[i];
        const newView = {id: modelView.id, code: modelView.code};
        if(modelView.typeId) newView.typeId = convertId(inserted.correspondanceTable, modelView.typeId);
        if(modelView.dashId) newView.dashId = convertId(inserted.correspondanceDashboards, modelView.dashId);
        appView.views.push(newView);
      }
    }
    const fields = ["licence", "view", "listed"];
    const values = [appModel.licence, appView, appModel.listed];
    if(appModel.open){ fields.push("open"); values.push(true);};
    if(appModel.showSale){ fields.push("showSale"); values.push(true);};
    if(appModel.showWf){ fields.push("showWf"); values.push(true);};
    if(appModel.showViz){ fields.push("showViz"); values.push(true);};
    await UpdateFunctions.updateSetting(Meteor.userId(), Meteor.userId(), "application", appId, fields, values); // settings with full history
    Applications.update({_id: appId}, {$set: {modelOn: appModel._id}}); // set restricted settings

    // set stats of template use
    if('modelUse' in appModel && appModel.modelUse > 0)
      Applications.update({_id: appModel._id}, {$inc: {modelUse: 1}});
    else
      Applications.update({_id: appModel._id}, {$set: {modelUse: 1}});

    const newApp = Applications.findOne({_id: appId}, {fields: {datatypes: 1, orgId: 1, lang: 1, langs: 1}});

    // update workspace quotas
    const workspace = Workspaces.findOne({_id: newApp.orgId}, {fields: {billing: 1, newBilling: 1}});
    const modelEstimates = Quotas.getModelEstimates(appModel, {noExplain: true, noPrice: true, noModel: true, noAverageUsers: true, currency: CurrenciesConfig.defaultCurrency(newApp.lang)});
    const estimatedBillingQuantities = Quotas.estimatedPlansQuantities({
      currency: (workspace.newBilling && workspace.newBilling.currency) ||  (workspace.billing && workspace.billing.currency) || (modelEstimates && modelEstimates.currency),
      frequency: (workspace.newBilling && workspace.newBilling.frequency) || (workspace.billing && workspace.billing.frequency) || (modelEstimates && modelEstimates.frequency),
      objectquota: modelEstimates.objectquota,
      filesquota: modelEstimates.filesquota,
      userquota: modelEstimates.userquota
    });
    const newBilling = _.pick(workspace.newBilling || workspace.billing || estimatedBillingQuantities, 'objectquota', 'filesquota', 'userquota', 'currency', 'frequency', 'free');
    newBilling.by = Meteor.userId();
    // console.log("pre-processQuotas", modelEstimates, estimatedBillingQuantities, newBilling);
    newBilling.objectquota = processQuotaCalc({
      field: 'objectquota',
      currentUse: (workspace.billing && workspace.billing.objUsage) || 0,
      billing: (workspace.billing && workspace.billing.objectquota) || 0,
      newBilling:  (workspace.newBilling && workspace.newBilling.objectquota) || 0,
      modelEstimate: modelEstimates.objectquota,
      estimatedPlanQuantity: estimatedBillingQuantities.objectquota
    });
    // console.log("objectquota", newBilling.objectquota);
    newBilling.filesquota = processQuotaCalc({
      field: 'filesquota',
      currentUse: (workspace.billing && workspace.billing.fileUsage) || 0,
      billing: (workspace.billing && workspace.billing.filesquota) || 0,
      newBilling: (workspace.newBilling && workspace.newBilling.filesquota) || 0,
      modelEstimate: modelEstimates.filesquota,
      estimatedPlanQuantity: estimatedBillingQuantities.filesquota
    });
    newBilling.userquota = processQuotaCalc({
      field: 'userquota',
      currentUse: (workspace.billing && workspace.billing.peakUsrs) || 0,
      billing: (workspace.billing && workspace.billing.userquota) || 0,
      newBilling: (workspace.newBilling && workspace.newBilling.userquota) || 0,
      modelEstimate: modelEstimates.userquota,
      estimatedPlanQuantity: estimatedBillingQuantities.userquota
    });
    newBilling.frequency = Math.max(
      (workspace.billing && workspace.billing.frequency) || 1,
      (workspace.billing && workspace.billing.frequency) || 1,
      (workspace.newBilling && workspace.newBilling.frequency) || 1,
      modelEstimates.frequency,
      estimatedBillingQuantities.frequency,
    );

    // update workspace newBilling if anything has changed
    if(  newBilling.objectquota != (workspace.newBilling || workspace.billing).objectquota
      || newBilling.filesquota != (workspace.newBilling || workspace.billing).filesquota
      || newBilling.userquota != (workspace.newBilling || workspace.billing).userquota
    ){
      newBilling.fromModel = true;
      Workspaces.update({_id: workspace._id}, {$set: {newBilling}});
    }
    // console.log("update newBilling", {workspace, newBilling, updateIt: newBilling.objectquota != (workspace.newBilling || workspace.billing).objectquota
    //   || newBilling.filesquota != (workspace.newBilling || workspace.billing).filesquota
    //   || newBilling.userquota != (workspace.newBilling || workspace.billing).userquota});

    if(newApp && newApp.datatypes && newApp.datatypes.length > 0){
      SimLog.findIn(newApp.datatypes);
      return Types.find({_id: {$in: newApp.datatypes}}, {fields: {_id: 1, i18n: 1}, sort: {order: 1}}).fetch();
    }
    return [];
  },
  recursiveInsertTypes: async function({wsId, appId, dataModelId, parentId, followingId, typeInsertOnly, alternativeName}){
    SimLog.path({wsId, appId, dataModelId, parentId, followingId, typeInsertOnly});
    check(wsId, Match.DocumentId);
    check(appId, Match.DocumentId);
    check(dataModelId, Match.OneOf(Match.DocumentId, [Match.DocumentId]));
    check(parentId, Match.Maybe(Match.DocumentId));
    check(followingId, Match.Maybe(Match.DocumentId));
    check(typeInsertOnly, Match.Maybe(Boolean));
    check(alternativeName, Match.Maybe(String));
    SystemRoles.checkHasRight('create', 'type', appId, Meteor.user(), 303);

    const dataModelIds = _.isArray(dataModelId) && dataModelId || [dataModelId]; // ensure this is an array

    const app = Applications.findOne(appId, {lang: 1, langs: 1});

    let result = {typeNames: [], typeIds: [], correspondanceTable: []};
    const moreWorkAtEnd = [];
    //start function
      function recursiveCopyType(dataModelId, parentId, followingId){
        SimLog.debug("add type to "+ wsId, appId);
        const datamodel = Types.findOne({_id: dataModelId},{fields: {on: 0, mod: 0, by: 0, modby: 0, prts: 0}});

        // small check to make sure we're not messing up stuff
        // if the model has a parent type but none is provided on creating the type
        if(datamodel.prts && datamodel.prts.length > 0 && !parentId){
          throw new Meteor.Error("Cannot create a new type from model if the parent of that type has not been created from its model yet. A model building error occured.");
        }

        if(datamodel){
          // add to general result object to report to user
          const modelName = Locale.field(datamodel, 'name', app, app.lang);
          result.typeNames.push(modelName);

          SimLog.debug("add recursive branch", modelName);
          const newType = _.omit(datamodel, ...dbSchema.TYPE.importOmit);
          newType.modelOn = datamodel._id;
          newType.orgId = wsId;
          newType.appId = appId;
          // console.log("OMIT DESCRIPTION", typeInsertOnly);
          if(typeInsertOnly){ // if the option to ignore description is enabled, remove it
            if(newType){
              delete newType.order;
              if(newType.i18n){
                const langs = Locale.availableLanguages;
                for (let i = 0; i < langs.length; i++) {
                  if(newType.i18n && newType.i18n[langs[i]] && newType.i18n[langs[i]].desc){
                    delete newType.i18n[langs[i]].desc;
                  }
                }
              }
            }
          }
          // if this is the first item and an alternative name has been provided and the model is a base model, use the alternative name instead
          if(dataModelId == dataModelIds && datamodel.basics && !!alternativeName){
           if(newType && newType.i18n){
             const langs = Locale.availableLanguages;
             for (let i = 0; i < langs.length; i++) {
               if(newType.i18n && newType.i18n[langs[i]] && newType.i18n[langs[i]].name){
                 newType.i18n[langs[i]].name = alternativeName;
               }
             }
           }
          }

          // if type is link, set it as a text for placeholder. Then modify as link once all types have been added
          if(SystemFields.isFieldType(datamodel.as,"link")){
            newType.as = "text";
          }

          newType.preventAutoFields = !datamodel.basics; // do create autofields for basics automatically generated model fields
          const newTypeId = Meteor.call("createType", parentId, followingId, newType.as, newType);


          // if this field is a link
          if(SystemFields.isFieldType(datamodel.as,"link")){
           // if link does not exist, ensure creation and link at end
            const linkmodel = Types.findOne({_id: datamodel.link}, {fields: {prts: 1, _id: 1}});
            // add the model to be created, in case it's not there yet
            const linkUltimateParentModelId = linkmodel.prts && linkmodel.prts.length > 0 && linkmodel.prts[0] || linkmodel._id; // ultimate parent or itself if there are none
            if(!~dataModelIds.indexOf(linkUltimateParentModelId)){
              dataModelIds.push(linkUltimateParentModelId);
            }

            // at the end of the entire type creation process find the link
            moreWorkAtEnd.push(()=>{
              const linktypeId = convertId(result.correspondanceTable, datamodel.link);
              //Types.findOne({appId: appId , modelOn: datamodel.link});
              if(linktypeId){
                // Types.update({_id: newTypeId}, {$set: {link: linktype._id }});
                Meteor.call("changeTypeDisplayAs", newTypeId, datamodel.as, linktypeId); // use method to make sure backlink is created
              }else console.error("no link type id found when creating new type");
            });
          }

          // console.log("SUBS?", datamodel);
          if(datamodel.sub && _.isArray(datamodel.sub) && datamodel.sub.length > 0){
            // get the subfield order based on db order
            const dataModelsSub = Types.find({_id: {$in: datamodel.sub}}, {fields: {_id: 1, order: 1}, sort: {order: 1}}).map(dm => dm._id);
            for(let i = 0 ; i < dataModelsSub.length; i++ ){
              var submodel = dataModelsSub[i];
              SimLog.debug("recursive call", "recursiveInsertTypes-sub", submodel);
              recursiveCopyType(submodel, newTypeId, null);
            }
          }

          // record correspondance so that we can migrate calculations at the end of the recursive copy.
          result.correspondanceTable.push([datamodel._id, newTypeId]);

          moreWorkAtEnd.push(()=>{
            // add the autofields links as we ignored them earlier when creating types
            const typeDetails = SystemFields.getFieldType(newType.as);
            if (typeDetails.autofields && typeDetails.autofields.length > 0){
              const setAutoField = {};
              for (let autoTypeTemplate of typeDetails.autofields) {
                if(datamodel.auto && datamodel.auto[autoTypeTemplate.auto]){
                  Meteor.call("changeAutoField", newTypeId, autoTypeTemplate.auto, convertId(result.correspondanceTable, datamodel.auto[autoTypeTemplate.auto]));
                }
              }
            }
          });

          return newTypeId;
        } else {
          console.warn("no datamodel found!", dataModelId);
        }
      }
    //end function

    //launch recursive type creation from model
    for (let i = 0; i < dataModelIds.length; i++) {
      const dmId = dataModelIds[i];
      // if this model has not been created yet (by recursion most likely), create it
      if(! convertId(result.correspondanceTable, dmId)){
        result.typeIds.push(recursiveCopyType(dmId, parentId, followingId));
      }
    }

    // process linking
    if(moreWorkAtEnd.length > 0){
      for (let i = 0; i < moreWorkAtEnd.length; i++) {
        moreWorkAtEnd[i]();
      }
    }

    // transpose formula and calculation settings
    for (let i = 0; i < result.correspondanceTable.length; i++) {
      const modelId = result.correspondanceTable[i][0];
      const typeId = result.correspondanceTable[i][1];

      const datamodel = Types.findOne({_id: modelId, $or: [{calc: true}, {initcalc: true}, {manualcalc: true},{formula: {$exists:true}}, {displ: {$exists:true}}, {direct: {$exists:true}}, {constFilt: {$exists:true}}, {reqFilt: {$exists:true}}, {valFilt: {$exists:true}}]}, {fields: {calc: 1, initcalc: 1, formula: 1, displ: 1, displc: 1, constFilt: 1, reqFilt: 1, valFilt: 1}});

      if(datamodel){
        const newTypeSet = {};
        // if formula, transpose
        if(datamodel.formula){ // for each model with calculation
          const formula = datamodel.formula;
          for (let j = 0; j < formula.length; j++) {
            if(formula[j].typeId){// if this formula node contains a reference to a type (model)
              formula[j].typeId = convertId(result.correspondanceTable, formula[j].typeId); // find the corresponding type to the type model
            }
          }
          newTypeSet.calc = datamodel.calc;
          newTypeSet.initcalc = datamodel.initcalc;
          newTypeSet.manualcalc = datamodel.manualcalc;
          newTypeSet.formula = formula; // save directly in the db, those are new types, no need to trigger calculation and all. There should be no data at that point
        }

        //constFilt
        if(datamodel.constFilt){
          const constFilt = datamodel.constFilt;
          for (let j = 0; j < constFilt.length; j++) {
            if(constFilt[j].type){// if this filter node contains a reference to a type (model)
              constFilt[j].type = convertId(result.correspondanceTable, constFilt[j].type); // find the corresponding type to the type model
            }
          }
          newTypeSet.constFilt = constFilt;
        }

        //reqFilt
        if(datamodel.reqFilt){
          const reqFilt = datamodel.reqFilt;
          for (let j = 0; j < reqFilt.length; j++) {
            if(reqFilt[j].type){// if this filter node contains a reference to a type (model)
              reqFilt[j].type = convertId(result.correspondanceTable, reqFilt[j].type); // find the corresponding type to the type model
            }
          }
          newTypeSet.reqFilt = reqFilt;
        }

        //valFilt
        if(datamodel.valFilt){
          const valFilt = datamodel.valFilt;
          for (let k = 0; k < valFilt.length; k++) {
            //valFilt[k].constFilt
            if(valFilt[k].constFilt){
              const constFilt = valFilt[k].constFilt;
              for (let j = 0; j < constFilt.length; j++) {
                if(constFilt[j].type){// if this filter node contains a reference to a type (model)
                  constFilt[j].type = convertId(result.correspondanceTable, constFilt[j].type); // find the corresponding type to the type model
                }
              }
              valFilt[k].constFilt = constFilt;
            }

            //valFilt[k].reqFilt
            if(valFilt[k].reqFilt){
              const reqFilt = valFilt[k].reqFilt;
              for (let j = 0; j < reqFilt.length; j++) {
                if(reqFilt[j].type){// if this filter node contains a reference to a type (model)
                  reqFilt[j].type = convertId(result.correspondanceTable, reqFilt[j].type); // find the corresponding type to the type model
                }
              }
              valFilt[k].reqFilt = reqFilt;
            }
          }
          newTypeSet.valFilt = valFilt;
        }



        //if display value, transpose
        if(datamodel.displ){
          const displ = datamodel.displ;
          for (let j = 0; j < displ.length; j++) {
            displ[j] = convertId(result.correspondanceTable, displ[j]); // find the corresponding type to the type model and swap type
          }
          newTypeSet.displ = displ;
        }

        if(datamodel.displc){
          newTypeSet.displc = convertId(result.correspondanceTable, datamodel.displc);
        }

        //if direct access values, transpose
        if(datamodel.direct){
          const direct = datamodel.direct;
          for (let j = 0; j < direct.length; j++) {
            direct[j] = convertId(result.correspondanceTable, direct[j]); // find the corresponding type to the type model and swap type
          }
          newTypeSet.direct = direct;
        }

        Types.update({_id: typeId},{$set: newTypeSet}); // save directly in the db, those are new types, no need to trigger calculation and all. There should be no data at that point

        if(SystemFields.isFieldType(datamodel.as, "object") && datamodel.sub && datamodel.sub.length > 0){
          // saved search
            const sppvs = SavedPerspectives.find({typeId: datamodel._id}).fetch();
            for (let modelPerspective of sppvs) {
              await Meteor.call("savePerspective", {
                name: modelPerspective.name,
                // skip: modelPerspective.skip,
                limit: modelPerspective.limit,
                sort: modelPerspective.sort && modelPerspective.sort.length > 0 && modelPerspective.sort.map((s)=>{ return [convertId(s[0]),s[1]];}) || null,
                text: modelPerspective.text,
                filter: modelPerspective.filter && modelPerspective.filter.length > 0 && modelPerspective.filter.map((f)=>{
                  return {
                    id: f.id,
                    op: f.op,
                    sub: f.sub,
                    type: convertId(f.type),
                    val: f.val,
                  };
                }) || [],
                columns: convertArrayOfIds(modelPerspective.columns),
                typeId: convertId(modelPerspective.typeId),
                appId: appId,
              });
            }

          // transform models
          const transformModels = TransformModels.find({typeId: typeId}).fetch();
          if(transformModels && transformModels.length > 0){
            const tags = {};
            for (let j = 0; j < datamodel.sub.length; i++) {
              const subTypeId = datamodel.sub[j];
              tags["{#type:"+subTypeId+"#}"] = "{#type:"+convertId(subTypeId)+"#}";
            }

            for (let transformModel of transformModels) {
              await Meteor.call("saveTransformModel", {
                name: transformModel.name,
                appId: appId,
                typeId: convertId(transformModel.typeId),
                content: transformModel.content.replace(new RegExp(Object.keys(tags).join("|"),"gi"), tg => tags[tg]),
              });
            }
          }

          // then trigger adding the actual data records at the end, but only for main types
          if(structure.data[datamodel._id] && structure.data[datamodel._id].length > 0 && !(datamodel.prts && datamodel.prts.length > 0)){
            processQueue.push(async ()=>{
              await importDataInAppRecursive(newTypeId, datamodel, /*parentDataId*/ null, /*parentDisplay*/ null, structure.data[datamodel._id]);
            });
          }
        }
      }
    }
    return result;
  }
});


Meteor.startup(function(){ // prepare AND launch once on server start
  let workspaceId;

  async function refreshModelsTags(){
    if(!workspaceId){
      workspaceId = (Workspaces.findOne({urlid: 'templates'}, {fields: {_id: 1}}) || {})._id
    }

    if(workspaceId){
      const modelsArray = await Applications.rawCollection().aggregate([
        {$match: {orgId: workspaceId, model: true}},
        {$project: {_id: 0, i18n: 1}},
      ]).toArray();
      // TODO move post-processing to mongodb aggregate framework when it supports the necessary operations
      if(modelsArray){
        try{
          _.unique(Locale.availableLanguages.map(l=>l.split('-')[0])).forEach((lang)=>{
            const models = [];
            modelsArray.forEach((m) => {
              if(m && m.i18n && m.i18n[lang]){
                models.push(m.i18n[lang].tags);
              }
            });
            GlobalValues.upsert({key: 'tags.'+lang}, {key: 'tags.'+lang, value: _.compact(_.uniq(_.flatten(models)))});
          });
        }catch(error){
          console.error("ERROR WHILE EXTRACTING MODELS TAGS", error);
        }
      }
    }
  }

  // update tags
  refreshModelsTags();

  Meteor.methods({
    getModelsNames: async function(lang){
      SimLog.path({lang});
      check(lang, Match.OneOf(...Locale.availableLanguages));
      try{
        const baseLang = lang.split("-")[0];
        const modelsNames = [];
        const modelsArray = await Applications.rawCollection().aggregate([
          {$match: {orgId: workspaceId, model: true, ["i18n."+baseLang+".name"]: {$exists: true}}}, //, screenshot: {$exists: true}
          {$sample: { size: 10}},
          {$project: {_id: 1, i18n: 1, urlid: 1, icon: 1, screenshot: 1}}
        ]).toArray();
        if(modelsArray){
          modelsArray.forEach((m) => {
            if(m && m.i18n && m.i18n[baseLang]){
              const name = m.i18n[baseLang].name;
              const desc = m.i18n[baseLang].desc;
              if(name){
                modelsNames.push({
                  _id: m._id,
                  urlid: m.urlid,
                  name, // s.prune(name, 50, "")
                  desc: desc,
                  iconUrl: m.icon && m.icon.tn && m.icon.tn[0] && m.icon.tn[0].url,
                  screenshotUrl: m.screenshot && m.screenshot[0] && m.screenshot[0] && m.screenshot[0].url
                })
              }
            }
          });
        }
        return modelsNames;
      }catch(error){
        console.error("ERROR WHILE EXTRACTING MODELS NAMES", error);
        return [];
      }
    },
    getModelsTags: function(lang){
      SimLog.path({lang});
      check(lang, Match.OneOf(...Locale.availableLanguages));
      return (GlobalValues.findOne({key: 'tags.'+lang.split("-")[0]}) || {}).value || [];
    },
    refreshModels: async function(){
      SimLog.path({});
      SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-datamodels');
      return await refreshModelsTags();
    },
    getJobsCategories: function(lang){
      SimLog.path({lang});
      check(lang, Match.OneOf(...Locale.availableLanguages));
      return GlobalValues.findOne({key: 'jobs.'+lang.split("-")[0]}, {fields: {_id: 0, key: 0}});
    },
    saveJobCategories: async function(lang, job, categories){
      SimLog.path({lang, job, categories});
      check(lang, Match.OneOf(...Locale.availableLanguages));
      check(job, String);
      check(categories, Match.Maybe([String]));
      SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-datamodels');
      if(!!categories)
        GlobalValues.upsert({key: 'jobs.'+lang.split("-")[0]}, {$set: {[job]: categories}});
      else
        GlobalValues.upsert({key: 'jobs.'+lang.split("-")[0]}, {$unset: {[job]: categories}});
      // return await refreshModelsTags();
      //TODO
    }
  });

  SyncedCron.add({
    name: 'Refresh app model pre-compute',
    schedule: function (parser) {
      return parser.text('every 6 hours');
    },
    job: function () {
      SimLog.checkpoint("App models tags pre-compute refresh")
      refreshModelsTags();
    }
  });
});
