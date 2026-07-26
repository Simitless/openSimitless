import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import '/imports/data/input/client/data.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
// import { Tracker } from 'meteor/tracker';

//console.log("LOAD selectRecords.js");

//import { selectRecords } from '/imports/tools/client/selectRecords.js';
// const { selectRecords } = await import('/imports/tools/client/selectRecords.js');

export async function selectRecords(settings, {multi=false , width="large" /*'wedium'*/, stepped=false} = {}){
  const prerunsettings = (typeof settings == 'function')? settings() : settings;
  if(!prerunsettings.appId || !prerunsettings.typeId) throw new Error("SelectRecords: missing appId or typeId", prerunsettings);
  if(Meteor.isDevelopment && (typeof settings == 'function') && stepped) console.warn("reactive function as settings is not compatible with stepped selection. Settings will be extracted from function ok, but they will NOT be reactive.");

  if(!stepped){ // instructions are not to step selection, select a record
    return await selectARecord(settings, {multi, width});
  }else{
    const type = Types.findOne(prerunsettings.typeId);
    if(type){
      if(type.prts && type.prts.length > 0){
        let lastRecord = undefined;
        // TODO
        for (let i = 0; i < type.prts.length; i++) {
          const currentType = type.prts[i];
          const lastRecordId  = await selectARecord(_.extend({}, prerunsettings, {typeId: currentType, parent: lastRecord}), {multi, width});
          // check the record selected is of the right type to continue else quit searching (same as cancellation)
          if(lastRecordId){
            lastRecord = DataManager.getCollection(currentType).findOne(lastRecordId);
            // console.log("selectedRecord", lastRecord);
            if(!lastRecord) return (multi?[]:null);
          }
        }
        if(lastRecord)
          return await selectARecord(_.extend({}, prerunsettings, {parent: lastRecord}), {multi, width}) || (multi?[]:null);
        else
          return (multi?[]:null);
      }else{ // no parent, just select a record, no need to step through
        return await selectARecord(settings, {multi, width});
      }
    }else{
      console.warn("Cannot select a record, type does not exist locally", typeId);
    }
  }
};


export async function selectARecord(settings, {multi=false, width="large"} = {}){
  const isFunction = typeof settings == 'function';

  return new Promise(async (resolve, reject) => {
    try{
      let currentSelection = multi && new ReactiveVar([]) || undefined;
      const { Popups } = await import('/imports/tools/client/popups/');
      const popup = await Popups.template(Template.data, {
        data: ()=>{
          const {appId, typeId, parent, message="", selected=(multi?[]:null)} = isFunction? settings() : settings;
          if(selected && selected.length > 0 && currentSelection) currentSelection.set(selected);
          return {
            app: Applications.findOne(appId),
            type: _.extend(Types.findOne(typeId), {as: "table"}),
            parent,
            selectMode: multi? "multi":"one",
            selected: selected || (multi?[]:null),
            currentSelection: currentSelection,
            selectMessage: message,
            selectCallbacks: {
              select: function(value){
                if(multi){
                  currentSelection && currentSelection.set(value);
                }else{
                  resolve(value);
                  Meteor.setTimeout(()=>{
                    popup.close();
                  }, 500);
                }
              },
              comitMultiSelection: function(){
                if(multi){
                  resolve(currentSelection && currentSelection.get());
                  Meteor.setTimeout(()=>{
                    popup.close();
                  }, 500);
                }
              },
              cancelSelection: function(){
                const {selected=(multi?[]:null)} = isFunction? settings() : settings;
                resolve(selected);
                Meteor.setTimeout(()=>{
                  popup.close();
                }, 500);
              },
              resetSelection: function(){
                if(currentSelection){
                  const {selected=(multi?[]:null)} = isFunction? settings() : settings;
                  currentSelection.set(selected);
                }
              }
            },
          };
        },
        width,
        close: ()=>{
          // console.log("close SelectBox, cancel");
          const {selected=(multi?[]:null)} = isFunction? settings() : settings;
          resolve(selected);
        }
      });
    }catch(e){
      reject(e);
    }
  });
}

// await selectRecords(()=>{
//   const context = Template.currentData();
//   return {
//     appId: context.app._id,
//     typeId: context.type._id,
//     message: Locale.translate('data_select_from_list'),
//     selected: context.currentVal
//   };
// })
