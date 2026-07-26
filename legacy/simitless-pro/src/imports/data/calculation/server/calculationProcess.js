import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { CalcFunctions } from '/imports/data/calculation/server/calculationsFunctions.js';
import { UpdateDataFunctions } from '/imports/data/input/server/methodsData.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types } from '/imports/database/collections/types.js';
import { Locale } from '/imports/locales/';
import { CalculationHistory } from '/imports/database/collections/calcHistory.js';
import {check, Match} from '/imports/security/extendCheck.js';

// import { calculationValueChangedRootIdIfNecessary } from '/imports/data/calculation/server/calculationProcess.js';
export function calculationValueChangedRootIdIfNecessary(dataId, typeId){ // parentDataId where value changed is stored, typeId of the value
  SimLog.debug("calculationValueChangedRootIdIfNecessary", {dataId, typeId});
  // check if any formula in the db has this typeId as an element of its calculation
  const calcTriggerTypes = Types.find({calc: true, "formula.typeId": typeId},{sort: {order: 1}}).fetch();

  // if so, grab the rest of the data
  if(calcTriggerTypes && calcTriggerTypes.length && calcTriggerTypes.length > 0){
    const changedType = Types.findOne({_id: typeId});
    const changedParentType = Types.getParent(changedType);

    return calculationValueChangedRootId(dataId, calcTriggerTypes, changedType, changedParentType);
  }
}

export function calculationValueChangedRootId(dataId, calcTriggerTypes, changedType, changedParentType){ // parentDataId where value changed is stored, typeId of the value
  SimLog.debug("calculationValueChangedRootId", {dataId, calcTriggerTypes, changedType, changedParentType});

  const changedParentData = DataManager.getCollection(changedParentType._id).findOne({_id: dataId});

  const rootIds  = [];
  // then loop around to perform each calculation that may have changed
  for(let i = 0; i< calcTriggerTypes.length; i++){
    // build the track back to the top of the function tree and track data and type too
    if(calcTriggerTypes[i].calc){
      rootIds.push([
        calcTriggerTypes[i],
        recursiveRootTypeSearch(
          calcTriggerTypes[i],
          _.findWhere(calcTriggerTypes[i].formula, {typeId: changedType._id}), /*calcNode*/
          changedParentType,
          changedParentData,
          changedType
        )
      ]);
    }
  }
  // console.log("ROOTIDS", rootIds);
  return rootIds;
}

function getParentCalcNode(formula, calcNodeId){
  // console.log("getParentCalcNode", {formula, calcNodeId}, _.find(formula, fn => !!~fn.elem.indexOf(calcNodeId)));
  return _.find(formula, fn => !!~fn.elem.indexOf(calcNodeId));
}

// global.trackFindings = [];

function recursiveRootTypeSearch(triggeredType, calcNode, functionParentType, functionParentData, functionType){
  SimLog.path({
    "triggeredTypeName": triggeredType && triggeredType.i18n && ((triggeredType.i18n.en && triggeredType.i18n.en.name) || (triggeredType.i18n.fr && triggeredType.i18n.fr.name)),
    "calcNodeOp": calcNode && calcNode.op,
    "functionParentTypeName": functionParentType && functionParentType.i18n && ((functionParentType.i18n.en && functionParentType.i18n.en.name) || (functionParentType.i18n.fr && functionParentType.i18n.fr.name)),
    "functionParentDataDispl": functionParentData && functionParentData.displ,
    "functionTypeName": functionType && functionType.i18n && ((functionType.i18n.en && functionType.i18n.en.name) || (functionType.i18n.fr && functionType.i18n.fr.name)),
  });
  // console.log("recursiveRootTypeSearch", {
  //   "triggeredTypeName": triggeredType && triggeredType.i18n && ((triggeredType.i18n.en && triggeredType.i18n.en.name) || (triggeredType.i18n.fr && triggeredType.i18n.fr.name)),
  //   "calcNodeOp": calcNode && calcNode.op,
  //   "functionParentTypeName": functionParentType && functionParentType.i18n && ((functionParentType.i18n.en && functionParentType.i18n.en.name) || (functionParentType.i18n.fr && functionParentType.i18n.fr.name)),
  //   "functionParentDataDispl": functionParentData && functionParentData.displ,
  //   "functionTypeName": functionType && functionType.i18n && ((functionType.i18n.en && functionType.i18n.en.name) || (functionType.i18n.fr && functionType.i18n.fr.name)),
  //   nextIf: !!(triggeredType && triggeredType.calc && calcNode && functionParentType && functionParentData && functionType),
  //   nextDecomp: {triggeredType, calcNode, functionParentType , functionParentData ,functionType},
  // });
  // debugger;
  if(triggeredType && triggeredType.calc && calcNode && functionParentType && functionParentData && functionType){
    if(calcNode.root){
      //re-calculate for that data
      // console.log("recursiveRootTypeSearch - RETURN ROOT DATA RESULT",  JSON.stringify(functionParentData, null, '  '));

      // trackFindings.push({
      //   "triggeredTypeName": triggeredType && triggeredType.i18n.en.name,
      //   "calcNodeOp": calcNode && calcNode.op,
      //   "functionParentTypeName": functionParentType && functionParentType.i18n.en.name,
      //   "functionParentDataDispl": functionParentData && functionParentData.displ,
      //   "functionTypeName": functionType && functionType.i18n.en.name,
      //   source: "ROOT",
      //   results: functionParentData,
      //   details: {triggeredType, calcNode, functionParentType, functionParentData, functionType},
      // });
      return functionParentData;
    }else{
      // console.log("IN recursiveRootTypeSearch", JSON.stringify({ triggeredType, calcNode, functionParentType, functionParentData, functionType }, null, '  '));
      // console.log("calcNode",  JSON.stringify({calcNode, calcNode}, null, '  '));
      if(calcNode.op == "object"){
        // console.log("RECURSIVE OBJECT");
        // link or panel
        const calcNodeType = Types.findOne({_id: calcNode.typeId});
        if(SystemFields.isFieldType(calcNode.as, 'link')){ //link
          const linkedData = DataManager.getCollection(calcNodeType.prts[calcNodeType.prts.length-1]).find({[calcNodeType._id]: functionParentData._id}).fetch();
          // console.log("linkedDataFound", {[calcNodeType._id]: functionParentData._id}, JSON.stringify(linkedData));
          const rootIds = [];
          for(let i=0; i< linkedData.length; i++){ // continue getting up the tree for EACH of the parent as a link is potentially a many-to-many relationship
            rootIds.push(recursiveRootTypeSearch(
              triggeredType,
              getParentCalcNode(triggeredType.formula, calcNode.id),
              Types.findOne(calcNodeType.prts[calcNodeType.prts.length-1]),
              linkedData[i],
              calcNodeType
            ));
          }
          // console.log("recursiveRootTypeSearch - RETURN OBJECT RESULT", rootIds);
          // trackFindings.push({
          //   "triggeredTypeName": triggeredType && triggeredType.i18n.en.name,
          //   "calcNodeOp": calcNode && calcNode.op,
          //   "functionParentTypeName": functionParentType && functionParentType.i18n.en.name,
          //   "functionParentDataDispl": functionParentData && functionParentData.displ,
          //   "functionTypeName": functionType && functionType.i18n.en.name,
          //   source: "LINK",
          //   results: rootIds,
          //   details: {triggeredType, calcNode, functionParentType, functionParentData, functionType},
          // });
          return rootIds;
        }else{
          if(SystemFields.isSingletonObject(calcNodeType.as)){ //panel are directly nested record, there's no next step to find the record like for a link
            const singleTonReturn = functionParentType.prts && recursiveRootTypeSearch(
              triggeredType,
              getParentCalcNode(triggeredType.formula, calcNode.id),
              Types.findOne(functionParentType.prts[functionParentType.prts.length-1]), //functionParentData, //
              DataManager.getCollection(functionParentType.prts[functionParentType.prts.length-1]).findOne({_id: functionParentData.prts[functionParentData.prts.length-1]}), //functionParentData, //
              calcNodeType
            );

            // trackFindings.push({
            //   "triggeredTypeName": triggeredType && triggeredType.i18n.en.name,
            //   "calcNodeOp": calcNode && calcNode.op,
            //   "functionParentTypeName": functionParentType && functionParentType.i18n.en.name,
            //   "functionParentDataDispl": functionParentData && functionParentData.displ,
            //   "functionTypeName": functionType && functionType.i18n.en.name,
            //   source: "PANEL",
            //   results: singleTonReturn,
            //   details: {triggeredType, calcNode, functionParentType, functionParentData, functionType},
            // });

            return singleTonReturn;
          }else{ // not a panel, return the object...
            // TODO check if that is necessary, Should it happen at all ?
            const notAPanelReturn = recursiveRootTypeSearch(
              triggeredType,
              getParentCalcNode(triggeredType.formula, calcNode.id),
              functionParentData,
              functionParentData,
              calcNodeType
            );
            // trackFindings.push({
            //   "triggeredTypeName": triggeredType && triggeredType.i18n.en.name,
            //   "calcNodeOp": calcNode && calcNode.op,
            //   "functionParentTypeName": functionParentType && functionParentType.i18n.en.name,
            //   "functionParentDataDispl": functionParentData && functionParentData.displ,
            //   "functionTypeName": functionType && functionType.i18n.en.name,
            //   source: "OTHER OBJECT",
            //   results: notAPanelReturn,
            //   details: {triggeredType, calcNode, functionParentType, functionParentData, functionType},
            // });

            return notAPanelReturn;
          }
        }
      }else if(calcNode.op == "parent"){
        // console.log("PARENT TRACKBACK",
        //   { functionParentType, calcNode, functionParentData,
        //     functionParentTypeSub: functionParentType.sub,
        //     calcNodeSubTypeId:           calcNode.subTypeId,
        //     functionParentDataParentCalcNodeSubTypeId: functionParentData[calcNode.subTypeId]
        //   });
        if(!!~functionParentType.sub.indexOf(calcNode.subTypeId)){
          const subType = Types.findOne({_id: calcNode.subTypeId});
          // !SystemFields.canHaveCalculableValue(item.as) // TODO check if field can have calculatable value ? (in case it changed)

          SimLog.findIn(functionParentData[calcNode.subTypeId]);
          const rootIds = recursiveRootTypeSearch(
            triggeredType,
            getParentCalcNode(triggeredType.formula, calcNode.id),
            subType,
            DataManager.getCollection(calcNode.subTypeId).findOne({_id: {$in: functionParentData[calcNode.subTypeId]}}),
            Types.findOne({_id: calcNode.typeId}),
          );
          // console.log("recursiveRootTypeSearch - RETURN PARENTS RESULT", rootIds);
          // trackFindings.push({
          //   "triggeredTypeName": triggeredType && triggeredType.i18n.en.name,
          //   "calcNodeOp": calcNode && calcNode.op,
          //   "functionParentTypeName": functionParentType && functionParentType.i18n.en.name,
          //   "functionParentDataDispl": functionParentData && functionParentData.displ,
          //   "functionTypeName": functionType && functionType.i18n.en.name,
          //   source: "PARENT",
          //   results: rootIds,
          //   details: {triggeredType, calcNode, functionParentType, functionParentData, functionType},
          // });
          return rootIds;
        }// else return endefined (nothing found) // types changed, formula is invalid
      }else if(calcNode.op == "objects"){
        // other objects such as tables
        const rootIds = recursiveRootTypeSearch(
          triggeredType,
          getParentCalcNode(triggeredType.formula, calcNode.id),
          Types.findOne(functionParentType.prts[functionParentType.prts.length-1]),
          DataManager.getCollection(functionParentType.prts[functionParentType.prts.length-1]).findOne({_id: functionParentData.prts[functionParentData.prts.length-1]}),
          Types.findOne({_id: calcNode.typeId}),

        );
        // console.log("recursiveRootTypeSearch - RETURN OBJECTS RESULT", rootIds);
        // trackFindings.push({
        //   "triggeredTypeName": triggeredType && triggeredType.i18n.en.name,
        //   "calcNodeOp": calcNode && calcNode.op,
        //   "functionParentTypeName": functionParentType && functionParentType.i18n.en.name,
        //   "functionParentDataDispl": functionParentData && functionParentData.displ,
        //   "functionTypeName": functionType && functionType.i18n.en.name,
        //   source: "OBJECTS",
        //   results: rootIds,
        //   details: {triggeredType, calcNode, functionParentType, functionParentData, functionType},
        // });
        return rootIds;
      }else if(calcNode.op == "backlinks"){
        // console.log("RECURSIVE BACKLINK");
        const linkedType = Types.findOne({linked: calcNode.typeId});
        const typeData = Types.findOne({_id: calcNode.typeId});
        const linkedParentData = DataManager.getCollection(linkedType._id).findOne({_id: functionParentData[typeData._id]});
        // console.log("recursiveRootTypeSearch - backlinks", {
        //   triggeredType: triggeredType,
        //   calcNodeNew: calcNode,
        //   functionParentTypeNew: linkedType,
        //   functionParentData,
        //   functionParentDataNew: linkedParentData,
        //   functionTypeNew: typeData,
        // });
        const rootIds = recursiveRootTypeSearch(
          triggeredType,
          getParentCalcNode(triggeredType.formula, calcNode.id),
          linkedType,
          linkedParentData,
          typeData,
        );
        // console.log("recursiveRootTypeSearch - RETURN BACKLINKS RESULT", rootIds);

        // trackFindings.push({
        //   "triggeredTypeName": triggeredType && triggeredType.i18n.en.name,
        //   "calcNodeOp": calcNode && calcNode.op,
        //   "functionParentTypeName": functionParentType && functionParentType.i18n.en.name,
        //   "functionParentDataDispl": functionParentData && functionParentData.displ,
        //   "functionTypeName": functionType && functionType.i18n.en.name,
        //   source: "BACKLINKS",
        //   results: rootIds,
        //   details: {triggeredType, calcNode, functionParentType, functionParentData, functionType},
        // });
        return rootIds;
      }else{
        //else just keep looping skipping functions that don't do context change until the root
        const rootIds = recursiveRootTypeSearch(
          triggeredType,
          getParentCalcNode(triggeredType.formula, calcNode.id),
          functionParentType,
          functionParentData,
          functionType
        );
        // console.log("recursiveRootTypeSearch - RETURN FUNCTION RESULT", rootIds);
        // trackFindings.push({
        //   "triggeredTypeName": triggeredType && triggeredType.i18n.en.name,
        //   "calcNodeOp": calcNode && calcNode.op,
        //   "functionParentTypeName": functionParentType && functionParentType.i18n.en.name,
        //   "functionParentDataDispl": functionParentData && functionParentData.displ,
        //   "functionTypeName": functionType && functionType.i18n.en.name,
        //   source: "FUNCTION",
        //   results: rootIds,
        //   details: {triggeredType, calcNode, functionParentType, functionParentData, functionType},
        // });
        return rootIds;
      }
    }
  }else if(Meteor.isDevelopment){
    console.log("No root to be found. Giving up searching. :-D");
  }
}

//recalculate the value of the data given a parent data object and a type to consider
// import { recalculateData } from '/imports/data/calculation/server/calculationProcess.js';
export async function recalculateData(callOrigin, byUserId, forUserId, type, dataItems){ //recalculateData(byUserId, forUserId, triggeredType, functionData_ArrayORId);
  SimLog.path({callOrigin, byUserId, forUserId, 'type._id': type && type._id || type,  'data._id': dataItems && (dataItems._id || (dataItems.map && dataItems.map((d)=>{ return d && d._id || d;})))});
  // 'data._id': dataItems && dataItems._id || dataItems // dataItem crashes when it's a collection as it tries stringifying it

  // console.log("DEBUG RECALCULATE DATA", {callOrigin, type, dataItems, origin: new Error(), isTrue: (type && dataItems && ((_.isArray(dataItems) && dataItems.length >0) || (typeof dataItems.forEach == "function") || (!_.isArray(dataItems))))});


  if(type && dataItems && ((_.isArray(dataItems) && dataItems.length >0) || (typeof dataItems.forEach == "function") || (!_.isArray(dataItems)))){
    const typeObject = (_.isObject(type))? type : Types.findOne({_id: type});

    if(typeObject && (typeObject.calc || typeObject.initcalc || typeObject.manualcalc)){
      const data = (typeof dataItems.forEach == "function")? dataItems : [dataItems];
      for(let parent of data) {
        const parentObject = (_.isObject(parent))? parent : DataManager.getCollection(typeObject.prts[typeObject.prts.length-1]).findOne({_id: parent});

        if(parentObject){
          const funct = _.findWhere(typeObject.formula, {root: true});
          if(funct){
            //TODO clear calculation errors before re-evaluating
            try{
              // cleanup old calculation history for this type
              CalculationHistory.update({typeId: typeObject._id}, {$inc: {retain: 1}}, { multi: true });
              CalculationHistory.remove({typeId: typeObject._id, retain: {$gte: 10}});
              const calcId = CalculationHistory.insert({typeId: typeObject._id, dataId: parentObject._id, retain: 0, steps:[], on: (new Date()).toISOString()});

              const calcVal = await CalcFunctions.evaluate(0, calcId, typeObject, parentObject, funct);
              // console.log("CALCULATION", "calculatedValue", calcVal);
              // set in data record
              if(parentObject[typeObject._id] != calcVal){
                // console.log("CALCULATION","calculatedValueChanged", {
                //     parentObject, typeObject, parent, type,
                //     parentObjectTypeObjectId: parentObject[typeObject._id],
                //     calcVal,
                //     parentObjectId: parentObject._id,
                //     typeObjectId: typeObject._id,
                //     isUndefined: ((_.isNaN(calcVal) || _.isUndefined(calcVal))? null: calcVal),
                //     funct,
                //     formula: typeObject.formula
                //   }
                // );
                try{
                  // if backlink, update linked object if there is one,

                  //else update data, if it exists (it could have been deleted in the meantime)
                  if(Types.findOne({_id: parentObject.typeId}, {fields: {_id: 1}}) && DataManager.getCollection(parentObject.typeId).findOne(parentObject._id)){
                    try{
                      console.log("recalculateData attempt", JSON.stringify({byUserId, forUserId, parentId: parentObject._id, typeId: typeObject._id})); //JSON.stringify(parentObject)
                      UpdateDataFunctions.updateData("UDFUD2", byUserId, forUserId, parentObject.typeId, parentObject._id, typeObject._id, ((_.isUndefined(calcVal))? null: calcVal)); // removed "_.isNaN(calcVal) ||" on 17-05-12 as it seems to hide bugs rather than be useful
                    }catch(error){
                      console.error("Cannot update data after calculation.", error, JSON.stringify(parentObject));
                      CalculationHistory.update({_id: calcId}, {$push: {errors: {code: error.error, reason: error.reason, details: error.details}}});
                    }
                  }else{
                    console.log("Ignoring update of calculated value, the record seems to have been deleted since calculation was triggered.", {byUserId, typeId: parentObject.typeId, dataId: parentObject._id, fieldId: typeObject._id, value: calcVal});
                    CalculationHistory.update({_id: calcId}, {$push: {errors: {code: 'deleted', reason: "Record was deleted while calculating. Ignoring result."}}});
                  }
                }catch(error){
                  console.warn("CAUGHT ERROR updating data after calculation", {error, parentObject, typeObject, calcVal, funct});
                  CalculationHistory.update({_id: calcId}, {$push: {errors: {code: error.error, reason: error.reason, details: error.details}}});
                }
              }
            }catch(e){
              console.error("Error performing user-defined calculation on database", e);
            }
          }
        }
      }
    }
  }
}

Meteor.methods({
  forceRecalculateData: async function(type, data){ // OR typeId, dataId
    SimLog.path({type: (type && type._id || type), data: (data && data._id || data)});
    check(type, Match.OneOf(Match.DocumentId, Match.ObjectIncluding({_id: Match.DocumentId})));
    check(data, Match.OneOf(Match.DocumentId, Match.ObjectIncluding({_id: Match.DocumentId, typeId: Match.DocumentId})));
    return await recalculateData('RD1', Meteor.userId(), Meteor.userId(), type, data);
  },
  forceRecalculateAllDataOfType: async function(typeToCalc, typeIdOfData){
    SimLog.path({typeToCalc, typeIdOfData});
    check(typeToCalc, Match.OneOf(Match.DocumentId, Match.ObjectIncluding({_id: Match.DocumentId})));
    check(typeIdOfData, Match.DocumentId);
    return await recalculateData('RD2', Meteor.userId(), Meteor.userId(), typeToCalc, DataManager.getCollection(typeIdOfData).find({typeId: typeIdOfData}));
  }
});


// -------------- Trigger recalc of all types in an app ------------
// var atps = Types.find({appId: 'LnHexrtrfaXaGkEh5', formula: {$exists: true}, calc: true}).fetch();
// async function updateAllTypes(){
//     for (let i = 0; i < atps.length; i++) {
//         const type = atps[i];
//         console.log(i, await Meteor.callWithLockAsync("forceRecalculateAllDataOfType", type._id, type.prts[type.prts.length-1]));
//     }
// }
// updateAllTypes();


// let exemple =
//  [
//     {
//       "id":"5cK4xH2Bq2D5CpYev",
//       "op":"objects",
//       "typeId":"Mv2Mf5LfDkZNnbdRb",
//       "elem":["r97xrpt6JNxsFgn2t"]
//     },
//     {
//       "id":"r97xrpt6JNxsFgn2t",
//       "op":"field",
//       "typeId":"RZLzGoBhp5QbZCtBZ",
//       "elem":[]
//     },
//     {
//       "id":"HrmKrn88Bo37xMbPn",
//       "op":"value",
//       "val":"3",
//       "elem":[]
//     },
//     {
//       "id":"6QoyPiioJ3dpYa3Xo",
//       "op":"sum",
//       "elem":["5cK4xH2Bq2D5CpYev","HrmKrn88Bo37xMbPn","Toa7vfo29cwMHtp2d"],
//       "root":true
//     },
//     {
//       "id":"Toa7vfo29cwMHtp2d",
//       "op":"object",
//       "typeId":"AWNDiZMgHRkWRwSL2",
//       "elem":["5mqwKRDW4yvKGsHfB"]
//     },
//     {
//       "id":"5mqwKRDW4yvKGsHfB",
//       "op":"object",
//       "typeId":"6x7zC6a7NW752koBw",
//       "elem":["GFjeyk6SFkGdNfPiK"]
//     },
//     {
//       "id":"GFjeyk6SFkGdNfPiK",
//       "op":"field",
//       "typeId":"4tn46e3YjxZx2AGGJ",
//       "elem":[]
//     }
//   ]
