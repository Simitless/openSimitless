import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { Types } from '/imports/database/collections/types.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { Applications } from '/imports/database/collections/applications.js';

//console.log("LOAD makeShowableVal.js");

export function makeShowableValFromObject(value, typeId){
  const type = Types.findOne({_id: typeId});
  if(type){
    if (SystemFields.canHaveAValue(type.as)) {
      if (SystemFields.isFieldType(type.as, "link")) {
        if (value){
          if(_.isArray(value)){
            if(value.length > 0){
              const val = _.compact(value.map((v) => {
                // const subscription = Template.instance().subscribe('data.display', type.link, v);
                const subscription = Data.mutualizedDisplayValueSubscription.subscribe(Template.instance(), type.link, v);
                const data = DataManager.getCollection(type.link).findOne({_id: v}, {fields: {displ: 1, displc: 1, appId: 1, typeId: 1}});
                if(data){
                  const app = Applications.findOne(data.appId, {fields: {urlid: 1}});
                  if(app){
                    return "<a href=\""+Router.currentLocale()+"/a/"+app.urlid+"/type/"+data.typeId+"/data/"+data._id+"\">"+data.displ+"</a>";
                  }else{
                    return data.displ;
                  }
                }
              })).join(", ");
              if(val){
                return new Spacebars.SafeString(val);
              }else{
                return val;
              }
            }
          }else{
            // const subscription = Template.instance().subscribe('data.display', type.link, value);
            const subscription = Data.mutualizedDisplayValueSubscription.subscribe(Template.instance(), type.link, value);
            const data = DataManager.getCollection(type.link).findOne({_id: value}, {fields: {displ: 1, displc: 1, appId: 1, typeId: 1}});
            if(data){
              const app = Applications.findOne(data.appId, {fields: {urlid: 1}});
              if(app){
                return new Spacebars.SafeString("<a href='"+Router.currentLocale()+"/a/"+app.urlid+"/type/"+data.typeId+"/data/"+data._id+"'>"+data.displ+"</a>");
              }else{
                if(data && data.displ){
                  return new Spacebars.SafeString(data.displ);
                }else{
                  return "";
                }
              }
            }
          }
        }
      } else if(SystemFields.isFileField(type.as)){
        if(value && value.name) return value.name; else return "";
      } else if (TypeCheck.isNumber(value) && SystemFields.isNumericField(type.as)) {
        return parseFloat(value);
      } else {
        return s.prune(value, 40);
      }
    } else {
      if (SystemFields.canHaveMultipleData(type.as)) {
        return (value && value.length)? value.length : 0;
      } else {
        if (value && value[0]) {
          // const subscription = Template.instance().subscribe('data.display', type._id, value[0]);
          const subscription = Data.mutualizedDisplayValueSubscription.subscribe(Template.instance(), type._id, value[0]);
          SimLog.findIn(value);
          const data = DataManager.getCollection(type._id).findOne({ _id: { $in: value } });
          if (data && data._id) {
            if(data && data.displ){
              return new Spacebars.SafeString(data.displ);
            }else{
              return "";
            }
          }
        }
      }
    }
  }
  return value;
}
