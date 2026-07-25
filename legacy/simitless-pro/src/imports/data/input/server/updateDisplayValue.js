import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
// import { SystemRoles } from '/imports/security/systemRoles.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';

// call DisplayValueTools.updateDisplayValue(data|dataId, type|typeId, [separator|" "], [IDstack])
export const DisplayValueTools = {  // import { DisplayValueTools } from '/imports/data/input/server/updateDisplayValue.js';
  updateDisplayValueIfNecessary: function(dataId, dataTypeContainingFields, fieldCodesThatChanged){ //DisplayValueTools.updateDisplayValueIfNecessary(dataId, dataTypeContainingFields, fieldCodesThatChanged)
    if(dataId && dataTypeContainingFields && dataTypeContainingFields.displ && fieldCodesThatChanged){
      Meteor.defer(() => {
        // check if display value needs refreshing for this record
        for(let g = 0; g< fieldCodesThatChanged.length; g++){
          if(!!~dataTypeContainingFields.displ.indexOf(fieldCodesThatChanged[g]) ){
            DisplayValueTools.updateDisplayValue(dataId, dataTypeContainingFields._id);
            break; // DONE, refreshed once, no need to repeat it for every change as it will just do the same thing again
          }
        }
        // check if display value needs refreshing for this record
        for(let g = 0; g< fieldCodesThatChanged.length; g++){
          if(dataTypeContainingFields.displc == fieldCodesThatChanged[g] ){
            DisplayValueTools.updateDisplayColor(dataId, dataTypeContainingFields._id);
            break; // DONE, refreshed once, no need to repeat it for every change as it will just do the same thing again
          }
        }
      });
    }
  },
  updateDisplayValue:  function (dataId, typeId, separator = "&ensp;", IdStack = []) {
    SimLog.debug("LIBFUNC", "updateDisplayValue", (dataId && dataId._id)? dataId._id: dataId, typeId, separator, IdStack);
    if (dataId) {
      const thistypeId = (typeId._id)? typeId._id: typeId;
      const thisdata = (dataId._id)? dataId: DataManager.getCollection(thistypeId).findOne({_id: dataId});
      if (thisdata) {
        const app = Applications.findOne(thisdata.appId, {fields: {i18n: 1, lang: 1, langs: 1}});
        const thistype = Types.findOne({_id: thistypeId}, {fields: {_id: 1, displ: 1, displc: 1, prts: 1, opts: 1}});
        if (thistype) {
          if (thistype.displ) {
            const values = [];
            for (let i = 0; i < thistype.displ.length; i++) {
              const subtype = Types.findOne({_id: thistype.displ[i]}, {fields: {_id: 1, as: 1, i18n: 1, appId:1, order: 1, link: 1, opts: 1, labels: 1}});
              values.push(DisplayValueTools.getDisplayValueOfField(app, thisdata, subtype, separator, IdStack));
            }
            const joinValues = _.compact(values).join(separator); // compact to avoid multiple &ensp; trailing the display value

            SimLog.debug("done processing display value", thisdata, values);

            if(joinValues != thisdata.displ){ // value has changed, update in DB, then trigger refresh on dependents
              DataManager.getCollection(thistypeId).update({_id: thisdata._id},{$set:{displ: joinValues}});

              //TODO extract as a separate job to improve performance
              Meteor.defer(()=>{
                // update parent records display value if needed
                if(thistype.prts && thistype.prts.length > 0){
                  if(Types.findOne({_id: thistype.prts[thistype.prts.length - 1], displ: thistype._id}, {fields: {_id: 1, opts: 1}})){
                    DataManager.getCollection(thistype.prts._id).find({[thistype._id]: thisdata._id}).forEach(function(d){
                      SimLog.debug("forEach parent display Value processing", d._id);
                      DisplayValueTools.updateDisplayValue(d, d.typeId, separator, IdStack);
                    });
                  }
                }

                // check if this display value was used anywhere else: get linked types
                _.unique(_.compact(Types.find({link: thistypeId}, {fields:{_id: 1, prts: 1, opts: 1}, sort: {order: 1}}).map((linkedType)=>{
                  return {
                    linked: linkedType,
                    parent: (linkedType.prts && linkedType.prts.length > 0 && linkedType.prts[linkedType.prts.length-1]) || null
                  };
                }))).forEach((parentsLinkedType)=>{
                  DataManager.getCollection(parentsLinkedType.parent).find({[parentsLinkedType.linked]: thisdata._id}).forEach(function(d){
                    SimLog.debug("forEach linked display Value processing", d._id);
                    DisplayValueTools.updateDisplayValue(d, d.typeId, separator, IdStack);
                  });
                });
              });
            }
          }
        }
      }
    }else {
      console.warn("displayValue: no dataId", this)
      return "";
    }
  },
  updateDisplayColor:  function (dataId, typeId) {
    SimLog.debug("LIBFUNC", "updateDisplayValue", (dataId && dataId._id)? dataId._id: dataId, typeId);
    if (dataId) {
      const thistypeId = (typeId._id)? typeId._id: typeId;
      const thisdata = (dataId._id)? dataId: DataManager.getCollection(thistypeId).findOne({_id: dataId});
      if (thisdata) {
        const app = Applications.findOne(thisdata.appId, {fields: {i18n: 1, lang: 1, langs: 1}});
        const thistype = Types.findOne({_id: thistypeId}, {fields: {_id: 1, displ: 1, displc: 1, prts: 1, opts: 1}});
        if (thistype) {
          if (thistype.displc) {
            const subtype = Types.findOne({_id: thistype.displc}, {fields: {_id: 1, as: 1, i18n: 1, appId:1, order: 1, link: 1, opts: 1, values: 1, colors: 1, labels: 1}});
            const value = SystemFields.getColor(subtype.as, subtype, thisdata[subtype._id]) || null;

            SimLog.debug("done processing display color", thisdata, value);

            if(value != thisdata.displc){ // value has changed, update in DB, then trigger refresh on dependents
              DataManager.getCollection(thistypeId).update({_id: thisdata._id},{$set:{displc: value}});

              // TODO see if this is necessary to propagate for colors is anyone missing it ? would it make sense ?
              //TODO extract as a separate job to improve performance
              // Meteor.defer(()=>{
              //   // update parent records display value if needed
              //   if(thistype.prts && thistype.prts.length > 0){
              //     if(Types.findOne({_id: thistype.prts[thistype.prts.length - 1], displc: thistype._id}, {fields: {_id: 1, opts: 1}})){
              //       DataManager.getCollection(thistype.prts._id).find({[thistype._id]: thisdata._id}).forEach(function(d){
              //         SimLog.debug("forEach parent display Value processing", d._id); // well, it should have only one anyway here...
              //         DisplayValueTools.updateDisplayColor(d, d.typeId, separator, IdStack);
              //       });
              //     }
              //   }
              //
              //   // check if this display value was used anywhere else: get linked types
              //   _.unique(_.compact(Types.find({link: thistypeId}, {fields:{_id: 1, prts: 1, opts: 1}, sort: {order: 1}}).map((linkedType)=>{
              //     return {
              //       linked: linkedType,
              //       parent: (linkedType.prts && linkedType.prts.length > 0 && linkedType.prts[linkedType.prts.length-1]) || null
              //     };
              //   }))).forEach((parentsLinkedType)=>{
              //     DataManager.getCollection(parentsLinkedType.parent).find({[parentsLinkedType.linked]: thisdata._id}).forEach(function(d){
              //       SimLog.debug("forEach linked display Value processing", d._id);
              //       DisplayValueTools.updateDisplayValue(d, d.typeId, separator, IdStack);
              //     });
              //   });
              // });
            }
          }else{
            if(thisdata.displc != null){
              DataManager.getCollection(thistypeId).update({_id: thisdata._id},{$set:{displc: null}});
            }
          }
        }
      }
    }else {
      console.warn("displayValue: no dataId", this)
      return "";
    }
  },
  getDisplayValueOfField: function(app, dataObject, fieldType, separator = "&ensp;", IdStack = [], unitSeparator = "&thinsp;"){
    const values = [];
    if(SystemFields.canHaveAValue(fieldType.as)){
      //field is a link
      if (SystemFields.isFieldType(fieldType.as, "link")) {
        if (IdStack.indexOf(dataObject[fieldType._id]) < 0) {
            IdStack.push(dataObject[fieldType._id]);
            const displData = DataManager.getCollection(fieldType.link).findOne({_id: dataObject[fieldType._id]},{fields: {_id: 1, displ: 1, displc: 1}});
            if(!s.isBlank(displData)){
              values.push(displData.displ);
            }
        } else {
            values.push("..."); // same data object already called, do not call recursively infinitely
        }
      }else if(fieldType.as == 'userselect' || fieldType.as == 'userstags'){
        if (IdStack.indexOf(dataObject[fieldType._id]) < 0) {
            IdStack.push(dataObject[fieldType._id]);
            const user = Meteor.users.findOne(dataObject[fieldType._id], {fields: {profile: 1, username: 1, _id: 1}});
            values.push(user && ((user.profile && !s.isBlank(user.profile.name) && user.profile.name) || (!s.isBlank(user.username) && user.username) || user._id) || (dataObject[fieldType._id] && 'o_o') || '');
        } else {
            values.push("..."); // same data object already called, do not call recursively infinitely
        }
      }else{
        // field is a data field
        let val = dataObject[fieldType._id];

        if(SystemFields.isBooleanField(fieldType.as)){
          // console.log("BOOLEAN FIELD", fieldType.opts, val);
          val = (val)? (fieldType.opts.valTrue || '') : (fieldType.opts.valFalse || '');
        }else if(SystemFields.isLabelDisplay(fieldType.as)){
          val = (val && Locale.field({i18n: fieldType.labels}, val, app)) || val;
        }

        const typeDescription = SystemFields.getFieldType(fieldType.as);
        const typeUnit = Locale.field(fieldType, 'unit', app);
        if(_.isFunction(typeDescription.toDisplayValue)){
          values.push(typeDescription.toDisplayValue(val) + ((typeUnit)? unitSeparator + typeUnit: ""));
        }else if(!s.isBlank(val)){
          if(_.isArray(val)){
            values.push(val.join(((typeUnit)? unitSeparator + typeUnit: "") + separator));
          }else if(_.isObject(val)){
            if(val.name){
              values.push(val.name + ((typeUnit)? unitSeparator + typeUnit: ""));
            }else{
              values.push(JSON.stringify(val) + ((typeUnit)? unitSeparator + typeUnit: ""));
            }
          }else{
            values.push(val + ((typeUnit)? unitSeparator + typeUnit: ""));
          }
        }
      }

    }else{ // field is an object
      if(dataObject[fieldType._id] && dataObject[fieldType._id].length > 0) { // typically, objects are stored in arrays (even panel single objects), check if there is something in the object
        if(SystemFields.canHaveMultipleData(fieldType.as)){
          const app = Applications.findOne(fieldType.appId, {fields: {i18n: 1, lang: 1, langs: 1}});
          return dataObject[fieldType._id].length + " " + Locale.field(fieldType, 'name', app, app.lang);// in case the sub-object can have multiple values (tables), return the rowCount + label
        }else{
          if (IdStack.indexOf(dataObject[fieldType._id]) < 0) {
            //this is a panel
            IdStack.push(dataObject[fieldType._id][0]);
            // get the displayValue of the first element
            const displData = DataManager.getCollection(fieldType._id).findOne({_id: dataObject[fieldType._id][0]},{fields:{_id: 1, displ: 1, displc: 1}});
            if(!s.isBlank(displData)){
              values.push(displData.displ);
            }
          } else {
              values.push("..."); // same data object, do not call recursively infinitely
          }
        }
      }
    }
    return values.join(separator);
  }
}



// <li><a href="#" title="Push the field to be recalculated (Most of the time, this is automatic and does not need to be done)." class="event_recalculateData"><i class="fas fa-superscript fa-fw"></i> Recalculate</a></li>
// "click .event_recalculateData": function(event, template){
//   stopEvent(event, template, this);
//   var button = template.$(".event_recalculateData");
//   var prevButtonContent = deactivatebutton(button);
//
//   Meteor.call("forceRecalculateData", this.type._id, this.parent._id, function(error, result){
//     reactivatebutton(button, prevButtonContent);
//   });
// }

// NOT USED FOR NOW, commenting out to save on bundle size
// Meteor.methods({
//   updateDisplayValue: function(dataId, typeId){
//     SimLog.path({dataId, typeId});
//     SystemRoles.checkHasRight('edit', 'data', typeId, Meteor.user(), 335);
//     DisplayValueTools.updateDisplayValue(dataId);
//   },
//   updateDisplayValueWithArgs: function(dataId, typeId, separator, IdStack){
//     SimLog.path({dataId, typeId, separator, IdStack});
//     SystemRoles.checkHasRight('edit', 'data', typeId, Meteor.user(), 334);
//     DisplayValueTools.updateDisplayValue(dataId, typeId, separator, IdStack);
//   }
// });
