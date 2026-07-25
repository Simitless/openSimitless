import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import { CalcTools } from './calculations.js';
import { Random } from 'meteor/random';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './newCalculationNode.html';
import './newCalculationNodeSearch.js';

//console.log("LOAD newCalculationNode.js");

Locale.addSource('formula');

Template.newCalculationNode.onCreated(function(){
  this.searchString = new ReactiveVar("");
  this.expandedCategory = new ReactiveVar([]);

});

Template.newCalculationNode.helpers({
  availableFunctions: function(arg){
    // console.log("availableFunctions", arg);
    if(arg && _.isArray(arg)){
      // console.log("availableFunctions - arg && _.isArray(arg)", _.filter(CalcTools.inventory,function(item){return !!~arg.indexOf(item.key)}));
      return _.filter(CalcTools.inventory,function(item){return !!~arg.indexOf(item.key)});
    }else if(arg == "..."){
      // console.log("availableFunctions - arg == ...", CalcTools.inventory);
      return CalcTools.inventory;
    }else{
      //remove objects with multiple values if not an array argument in the function
      // console.log("availableFunctions - else", _.filter(CalcTools.inventory,function(item){return item.key != "objects"}));
      return _.filter(CalcTools.inventory,function(item){return item.key != "objects"});//no objects as we would need to do something with them first (average, sum, etc...)
    }
  },
  filterFunctions(fns, searchString){
    return _.compact(fns.map((f)=>{
      f.name = Locale.translate('calc_function_name_'+f.key);
      f.desc = Locale.translate('calc_function_desc_'+f.key);
      if(!s.isBlank(searchString)){
        const cleanedSearch = s.cleanDiacritics(searchString).toLowerCase();
        if(
          s.include(s.cleanDiacritics(f.name).toLowerCase(), cleanedSearch)
          || s.include(s.cleanDiacritics(f.desc).toLowerCase(), cleanedSearch)
          || s.include(f.key, cleanedSearch)
          || f.args && f.args.length > 0 && s.include(f.args.join(' '), cleanedSearch)
          || f.categories && f.categories.length > 0 && s.include(f.categories.join(' '), cleanedSearch) ){
          // this won't highlight where diacritiques were in play
          f.name = s.replaceAll(f.name, searchString, '<b class="text-success"><u>'+searchString+'</u></b>');
          f.desc = s.replaceAll(f.desc, searchString, '<b class="text-success"><u>'+searchString+'</u></b>');
          return f;
        }
      }else return f;
    }));
  },
  categorizeFunctions(fns, instance, currFnOp){
    return _.compact(CalcTools.inventoryCategories.map((category)=>{
      const ffns = _.filter(fns, (f)=>{ return !!~f.categories.indexOf(category)})
      if(ffns && ffns.length>0 ){
        ffns.forEach((fn)=>{if(fn.key == currFnOp) instance.expandedCategory.addToSet(category)});
        return {
          key: category,
          fns: ffns,
        }
      }
    }));
  },
  getObjectParent: function(type, calcParentId){
    // console.log("getObjectParent", type, calcParentId);
    if(type && type.prts && type.prts.length > 0){
        let parentType = Types.getParent(type);

        if(calcParentId){
          // build the track back to the top of the function tree or until there is a typeId
          const functString = [_.findWhere(type.formula,{id: calcParentId})];
          while(!functString[functString.length-1].root && !functString[functString.length-1].typeId){
            const newFunct = _.find(type.formula,function(fn){
              return fn.elem.indexOf(functString[functString.length-1].id)>-1 ;
            });
            if(newFunct){
              functString.push(newFunct);
            }else break;
          }
          //if we found the most recent type, let's set it as a parent for the listing
          if(functString[functString.length-1].typeId){
            parentType = Types.findOne({_id: functString[functString.length-1].typeId});
          }

          // in case it's a backlink, need to go one further step up the tree to the actual backlinked object
          if(functString[functString.length-1].op == 'backlinks'){
            parentType = Types.getParent(parentType);
          }

        }

        // if the type is a link, get the main type from the link
        if(SystemFields.isFieldType(parentType.as, 'link') && parentType.link){
          parentType = Types.findOne({_id: parentType.link});
        }
        // console.log("getObjectParent - return", parentType);
        return parentType;
    }
  },
  getBacklinksList: function(parentType){
    // console.log("getBacklinksList", parentType);
    if(parentType && parentType._id && parentType.linked && parentType.linked.length > 0){
      SimLog.findIn(parentType.linked);
      const linkableTypes = Types.find({_id: {$in: parentType.linked}}, {sort: {order: 1}}).fetch();
      // console.log("getBacklinksList - result", {linkableTypes});
      return linkableTypes;
    }
  },
  getParentObjectList: function(parentType){
    // console.log("getParentObjectList", parentType);
    if(parentType && parentType.prts){
      const linkableTypes = Types.find({_id: parentType.prts[parentType.prts.length-1]}, {sort: {order: 1}}).fetch();
      // console.log("getMultiObjectList - calculableValue", linkableTypes);
      return linkableTypes;
    }
  },
  getMultiObjectList: function(parentType){
    // console.log("getMultiObjectList", parentType);
    if(parentType && parentType.sub){
      SimLog.findIn(parentType.sub);
      const allLinkableTypes = Types.find({_id: {$in: parentType.sub}}, {sort: {order: 1}}).fetch();
      const calculableValue = _.filter(allLinkableTypes, function(item){
        return !SystemFields.canHaveCalculableValue(item.as) && SystemFields.canHaveMultipleData(item.as);
      });
      // console.log("getMultiObjectList - calculableValue", calculableValue);
      return calculableValue;
    }
  },
  getAppTypes: function(app){
    if(app.datatypes && app.datatypes.length > 0){
      return Types.find({_id: {$in: app.datatypes}}).fetch();
    }
  },
  getSingleObjectList: function(parentType){
    // console.log("getSingleObjectList", parentType);
    if(parentType && parentType.sub){
      SimLog.findIn(parentType.sub);
      const allLinkableTypes = Types.find({_id: {$in: parentType.sub}}, {sort: {order: 1}}).fetch();
      return _.filter(allLinkableTypes, function(item){
        return !SystemFields.canHaveCalculableValue(item.as) && !SystemFields.canHaveMultipleData(item.as) && !SystemFields.isFileField(item.as);
      });
    }
  },
  getFieldList: function(parentType, type){
    // console.log("getFieldList", parentType);
    if(parentType && parentType.sub){
      SimLog.findIn(parentType.sub);
      const allLinkableTypes = Types.find({_id: {$in: parentType.sub}}, {sort: {order: 1}}).fetch();
      const cyclicDependencyList = _.object(Types.find({calc: true, formula: {$exists: true}, "formula.op": "field"}).map((t)=>{ return [t._id,_.map(_.filter(t.formula,(f)=>{return f.op == "field"}),(ti)=>{return ti.typeId;})]}));
      return _.filter(allLinkableTypes, function(item){
        return SystemFields.canHaveCalculableValue(item.as) && (item._id != type._id) && !hasCyclicDependency(cyclicDependencyList, type._id, item._id);
      });
    }
  },
  getInternalFieldsList: function(parentType, type){
    // console.log("getFieldList", parentType);
    if(parentType && parentType.sub){
      SimLog.findIn(parentType.sub);
      const allLinkableTypes = Types.find({_id: {$in: parentType.sub}}, {sort: {order: 1}}).fetch();
      const cyclicDependencyList = _.object(Types.find({calc: true, formula: {$exists: true}, "formula.op": "field"}).map((t)=>{ return [t._id,_.map(_.filter(t.formula,(f)=>{return f.op == "field"}),(ti)=>{return ti.typeId;})]}));
      return _.filter(allLinkableTypes, function(item){
        return !SystemFields.canHaveCalculableValue(item.as) && (item._id != type._id) && !hasCyclicDependency(cyclicDependencyList, type._id, item._id);
      });
    }
  },
  getMetaFieldsList: function(parentType, type){
    // console.log("getFieldList", parentType);
    if(parentType && parentType.sub){
      SimLog.findIn(parentType.sub);
      const currentLanguage = Locale.getLanguage();
      const allLinkableTypes = SystemFields.metaTypes.map((mt)=>{ mt.i18n = {[currentLanguage]: {name: Locale.translate('metatype_name_'+mt._id)}} ; return mt;});
      const cyclicDependencyList = _.object(Types.find({calc: true, formula: {$exists: true}, "formula.op": "field"}).map((t)=>{ return [t._id,_.map(_.filter(t.formula,(f)=>{return f.op == "field"}),(ti)=>{return ti.typeId;})]}));
      const metaFields = _.filter(allLinkableTypes, function(item){
        return (item._id != type._id) && !hasCyclicDependency(cyclicDependencyList, type._id, item._id); //SystemFields.canHaveCalculableValue(item.as) &&
      });
      metaFields.unshift({_id:'_id', as:'identicode', dir:1, i18n: {[Locale.getLanguage()]: {name: Locale.translate('metatype_name__id')}}});
      return metaFields;
    }
  }
});


Template.newCalculationNode.events({
  "input .event_updateFilter": _.debounce(function(event, template){
    stopEvent(event, template, this);
    template.searchString.set(event.target.value);
  }, 1000),
  "click .event_toggleExpandFns": function(event, template){
    stopEvent(event, template, this);
    template.expandedCategory.toggleInArray(this.category.key);
  },
});


function hasCyclicDependency(cyclicList, typeId, itemId){ // typeId: [itemId] equivalent list
  // console.log("hasCyclicDependency", {cyclicList, typeId, itemId});
  let result = false;
  if(cyclicList[itemId] && cyclicList[itemId].length > 0){
    for (const tId of cyclicList[itemId]) {
      if(tId == typeId){
        // console.log("hasCyclicDependency-resTrue", {cyclicList, typeId, itemId, result: true});
        return true; // found, stop searching
      }else{
        result = result || hasCyclicDependency(cyclicList, typeId, tId); // return previous results and if not true, continue searching
      }
    }
  }
  // console.log("hasCyclicDependency-res", {cyclicList, typeId, itemId, result});
  return result;
}

Template.newCalculationNodeSelect.events({
  "click .event_selectFunction": async function(event, template){
    stopEvent(event, template, this);
    template.$(event.target).addClass('active');
    const fnKey = template.data.availFunct.key;
    const calculatedType = template.data.type;
    const id = template.data.id;
    const parentId = template.data.parentId;
    const argPosition = template.data.argPosition;

    let fnItem = null;
    if(id){ // replace existing
      existingFnItem = _.findWhere(calculatedType.formula, {id: id});
      Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", existingFnItem, processErrorLoc(408));
      fnItem = {
        id: existingFnItem.id,
        op: fnKey,
        elem: existingFnItem.elem
      }
    }else{ // new function
      fnItem = {
        id: "calc"+Random.id(),
        op: fnKey,
        elem: [],
      };

      if(parentId){ // add to parent if there is one
        const parentItem = _.findWhere(calculatedType.formula, {id: parentId});
        Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(409));
        if(typeof argPosition != "undefined" && argPosition != null){
          parentItem.elem[argPosition] = fnItem.id;
        }else{
          parentItem.elem.push(fnItem.id);
        }
        Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(399));
      }else{ // else mark as root item
        fnItem.root = true;
      }
    }
    Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", fnItem, processErrorLoc(400));
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.hideAll();
  },
});

Template.newCalculationNodeDelete.events({
  'click .event_deleteFunction': async function(event, template){
    stopEvent(event, template, this);
    template.$(event.target).addClass('active');
    const calculatedType = template.data.type;
    const id = template.data.id;
    const parentId = template.data.parentId;
    const argPosition = template.data.argPosition;

    if(id){ // delete if existing
      const idToRemove = [id];
      for(let i = 0; i< idToRemove.length; i++){
        const fnItem = _.findWhere(calculatedType.formula, {id: idToRemove[i]});
        if(fnItem){
          idToRemove.push(...fnItem.elem);
          Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", fnItem, processErrorLoc(410));
        }
      }

      if(parentId){ // add to parent if there is one
        const parentItem = _.findWhere(calculatedType.formula, {id: parentId});
        Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(411));
        for(let j = 0; j < parentItem.elem.length; j++){
          if(parentItem.elem[j] == id){
            parentItem.elem[j] = null;
            if(!argPosition){
              parentItem.elem = _.compact(parentItem.elem); // TODO maybe should only compact when "...", what about mendatory arguments?
            }
          }
        }
        Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(401));
      }
    }

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.hideAll();
  },
});


Template.newCalculationNodeFixedValue.events({
  'submit .event_fixedValue': async function(event, template){
    stopEvent(event, template, this);

    template.$(".select_valueForm").addClass('active');
    const fixedValue = event.target.inputValue.value;
    const fnKey = template.data.availFunct.key;
    const calculatedType = template.data.type;
    const id = template.data.id;
    const parentId = template.data.parentId;
    const argPosition = template.data.argPosition;

    let fnItem = null;
    if(id){ // replace existing
      fnItem = _.findWhere(calculatedType.formula, {id: id});
      Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", fnItem, processErrorLoc(412));
      fnItem.op = fnKey;
      fnItem.val = fixedValue;
    }else{ // new function
      fnItem = {
        id: "calc"+Random.id(),
        op: fnKey,
        val: fixedValue,
        elem: [],
      };

      if(parentId){ // add to parent if there is one
        const parentItem = _.findWhere(calculatedType.formula, {id: parentId});
        Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(413));
        if(typeof argPosition != "undefined" && argPosition != null){
          parentItem.elem[argPosition] = fnItem.id;
        }else{
          parentItem.elem.push(fnItem.id);
        }
        Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(402));
      }else{ // else mark as root item
        fnItem.root = true;
      }
    }
    Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", fnItem, processErrorLoc(403));

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.hideAll();
  },
});

Template.newCalculationNodeValueType.events({
  'submit .event_valueType': async function(event, template){
    stopEvent(event, template, this);
    template.$(".select_valueForm").addClass('active');
    const fixedValue = event.target.fieldId.value;
    const fnKey = template.data.availFunct.key;
    const calculatedType = template.data.type;
    const id = template.data.id;
    const parentId = template.data.parentId;
    const argPosition = template.data.argPosition;

    let fnItem = null;
    if(id){ // replace existing
      fnItem = _.findWhere(calculatedType.formula, {id: id});
      Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", fnItem, processErrorLoc(414));
      fnItem.op = fnKey;
      fnItem.typeId = fixedValue;

      if(fnKey == 'parent') fnItem.subTypeId = template.data.objectParent._id; // this is needed to backtrack in server/calculationProcess.js
    }else{ // new function
      fnItem = {
        id: "calc"+Random.id(),
        op: fnKey,
        typeId: fixedValue,
        elem: [],
      };
      if(fnKey == 'parent') fnItem.subTypeId = template.data.objectParent._id; // this is needed to backtrack in server/calculationProcess.js

      if(parentId){ // add to parent if there is one
        const parentItem = _.findWhere(calculatedType.formula, {id: parentId});
        Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(415));
        if(typeof argPosition != "undefined" && argPosition != null){
          parentItem.elem[argPosition] = fnItem.id;
        }else{
          parentItem.elem.push(fnItem.id);
        }
        Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(405));
      }else{ // else mark as root item
        fnItem.root = true;
      }
    }
    Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", fnItem, processErrorLoc(406));
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.hideAll();
  }
});


Template.newCalculationBacklinkNodeValueType.events({
  'submit .event_backlinkValueType': async function(event, template){
    stopEvent(event, template, this);
    template.$(".select_valueForm").addClass('active');
    const fixedValue = event.target.fieldId.value;
    const fnKey = template.data.availFunct.key;
    const calculatedType = template.data.type;
    const id = template.data.id;
    const parentId = template.data.parentId;
    const argPosition = template.data.argPosition;

    let fnItem = null;
    if(id){ // replace existing
      fnItem = _.findWhere(calculatedType.formula, {id: id});
      Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", fnItem, processErrorLoc(414));
      fnItem.op = fnKey;
      fnItem.typeId = fixedValue;
    }else{ // new function
      fnItem = {
        id: "calc"+Random.id(),
        op: fnKey,
        typeId: fixedValue,
        elem: [],
      };

      if(parentId){ // add to parent if there is one
        const parentItem = _.findWhere(calculatedType.formula, {id: parentId});
        Meteor.callWithLock("removeSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(415));
        if(typeof argPosition != "undefined" && argPosition != null){
          parentItem.elem[argPosition] = fnItem.id;
        }else{
          parentItem.elem.push(fnItem.id);
        }
        Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", parentItem, processErrorLoc(405));
      }else{ // else mark as root item
        fnItem.root = true;
      }
    }
    Meteor.callWithLock("addSetting","type", calculatedType._id, "formula", fnItem, processErrorLoc(406));
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.hideAll();
  }
});
