import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { WorkflowSteps } from '/imports/database/collections/workflows.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';

//console.log("LOAD workflowConfig.js");

export const WorkflowConfig = {  // import { WorkflowConfig } from '/imports/workflows/workflowConfig.js';
  triggers: [
    { 	code: "manual", 			name: "wf_trigger_name_manual"		},
  //{ 	code: "datatrigger", 	name: "wf_trigger_name_trigger_from_db",									out: ["type","data"],  },
  //{		code: "datacheck",		name: "wf_trigger_name_check_db",	out: ["type","data"],													 },
  //{		code: "pagecheck",		name: "wf_trigger_name_check_page",																 							 },
  //{		code: "filecheck",		name: "wf_trigger_name_check_file",																			 				 },
  ],
  getTriggers: function(fieldCode){
    return _.findWhere(this.triggers, { code: fieldCode });
  },
  getTriggersSettingsTemplate: function(fieldCode){
    const name = "wf_"+fieldCode+"_settings";
    if(!!Template[name]){
      return name;
    }
  },
  //in/out possible codes: "type", "data", "parentType", "parentData", "subtype", "multiData"
  stepTypes: [
    // {
    //   code: "type",
    // 	 name: "wf_steps_name_type",
    // 	 logicalNext: "create",
    //   in: [
    // 		 {code: "parentType", name: "Parent Data Type", optional: true, compatible: ["type"]}
    // 	 ],
    //   out: [
    // 		 {code: "type", name: "Data Type"}
    // 	 ],
    // },
    // {
    //   code: "context",
    //   name: "wf_steps_name_context",
    // 	 logicalNext: "create",
    //   in: [
    // 		 {code: "type", name: "Data Type", compatible: ["type"]},
    // 		 {code: "parentData", name: "Parent Data Type", optional: true, compatible: ["data"]},
    // 		 {code: "data", name: "Data Record", optional: true, compatible: ["data"]} //copyFrom
    // 	 ],
    //   out: [{code: "type"},{code: "data"}],
    // },
    {
      code: "create",
      name: "wf_steps_name_create",
      logicalNext: "edit",
      silent: true,
      in: [
        {code: "parentType", 	name: "wf_options_name_parent_data_type", 		dbCode:"parentTypeId", 	template: "typeSelection", 	optional: true, 	compatible: ["type"], 	getFromEarlierSteps: true, 	requireMatchSiblingInherited: ["parentData"],		incompatibleSiblingInherited: ["type"], 	},
        {code: "parentData", 	name: "wf_options_name_parent_data_record", 	dbCode:"parentDataId", 	template: "dataSelection", 	optional: true, 	compatible: ["data"], 	getFromEarlierSteps: true,	requireMatchSiblingInherited: ["parentType"],		incompatibleSiblingInherited: ["type"]		},
        {code: "type", 				name: "wf_options_name_data_type_to_create", 	dbCode:"typeId", 				template: "typeSelection", 										compatible: ["type"], 																																							incompatibleSiblingInherited: ["parentType", "parentData"]		},
      ],
      out: [
        {code: "type", 				name: "wf_options_name_data_type",						dbCode:"typeId"},
        {code: "data", 				name: "wf_options_name_new_data_record", 			dbCode:"dataId"}
      ],
      action: async function(callerId, userId, inVars){
        console.log("WORKFLOW ACTION CREATE", inVars);
        //create data record

        // await import('/imports/data/input/client/methodsData.js');
        const dataId = Meteor.call('insertNewData', inVars.parentDataId, inVars.typeId); //newData

        //add type and data to out array
        const out = {
          typeId: inVars.typeId,
          dataId: dataId,
        };

        return out;
      },
    },
    {
      code: "edit",
      name: "wf_steps_name_edit",
      logicalNext: "edit",
      silent: false,
      in: [
        {code: "type", 					name: "wf_options_name_data_type", 					dbCode:"typeId", 				template: "typeSelection", 											compatible: ["type"], 	getFromEarlierSteps: true, 	requireMatchSiblingInherited: ["data"]			},
        {code: "data", 					name: "wf_options_name_data_record", 				dbCode:"dataId", 				template: "dataSelection", 											compatible: ["data"], 	getFromEarlierSteps: true, 	requireMatchSiblingInherited: ["type"]			},
        {code: "subTypes", 			name: "wf_options_name_types_settings", 		dbCode:"subTypes", 			template: "subTypesSelection", 	optional: true, compatible: [], 																		requireSiblingSet: ["type"]									},
      ],
      out: [
        {code: "type", 					name: "wf_options_name_data_type",					dbCode:"typeId"},
        {code: "data", 					name: "wf_options_name_edited_data_record", dbCode:"dataId"}
      ],
      template: "editDataWorkflow",
      validate: async function(inVars, step){
        if(inVars){
          const data = DataManager.getCollection(inVars.typeId).findOne(inVars.dataId);
          const type = Types.findOne(inVars.typeId);
          if(type){
            if(inVars.subTypes && inVars.subTypes.length > 0){
              type.sub = inVars.subTypes;
            }

            if(data){
              let objectValid = true;
              for (let i = 0; i < type.sub.length; i++) {
                const subType = Types.findOne(type.sub[i]);
                if(SystemFields.isArrayField(subType.as)){
                  if(data[subType._id] && data[subType._id].length > 0){
                    let valValid = true;
                    for(let i=0; i< data[subType._id].length; i++){
                      valValid = valValid
                                   && await FilterTools.validateUniqueness(subType, data._id, data[subType._id][i])
                                   && FilterTools.validateConstraints(subType, data[subType._id][i])
                                   && FilterTools.validateValueConstraints(data, subType, data[subType._id][i]);
                      if(!valValid) break;
                    }
                    objectValid = objectValid && valValid;
                  }else{
                    objectValid = objectValid
                                  && await FilterTools.validateUniqueness(subType, data._id, null)
                                  && FilterTools.validateConstraints(subType, null)
                                  && FilterTools.validateValueConstraints(data, subType, null);
                  }
                }else{
                  objectValid = objectValid
                                && await FilterTools.validateUniqueness(subType, data._id, data[subType._id])
                                && FilterTools.validateConstraints(subType, data[subType._id])
                                && FilterTools.validateValueConstraints(data, subType, data[subType._id]);
                }
                console.log("step", i, subType, data[subType._id], objectValid);
                if(!objectValid) return false;
              }
              console.log("validate-out", objectValid);
              return objectValid;
            }
          }
        }
        return false;
      }
    },
    // {
    //   code: "user",
    //   name: "wf_steps_name_user",
    // },
    // {
    //   code: "valid",
    //   name: "wf_steps_name_valid",
    // },
    // {
    //   code: "notify",
    //   name: "wf_steps_name_notify",
    // },
    // {
    //   code: "email",
    //   name: "wf_steps_name_email",
    // },
  ],
  getWorkflowStepDefinition: function(stepType){
    return _.findWhere(this.stepTypes, { code: stepType });
  },
  getWorkflowStepName: function(stepType){
    const def = _.findWhere(this.stepTypes, { code: stepType });
    if(def)
      return Locale.translate(def.name);
  },
  getWorkflowLogicalNext: function(stepType){
    const def = _.findWhere(this.stepTypes, { code: stepType });
    if(def && def.logicalNext)
      return def.logicalNext;
    else("create")
  },
  getWorkflowDefaultInSettings: function(stepType, prevStepType){
    const def = _.findWhere(this.stepTypes, { code: stepType });
    const prevDef = (prevStepType)? _.findWhere(this.stepTypes, { code: prevStepType }): null;
    if(def){
      const defaultSettings = def.in.map((v) => {
        const defValue = {code: v.code};
        if(prevDef && (!v.optional || v.code == "parentType" || v.code == "parentData")){
          const compatibleOptions = _.filter(prevDef.out, (o)=>{return !!~v.compatible.indexOf(o.code)});
          if(compatibleOptions && compatibleOptions.length > 0){
            defValue.src = "prev";
            defValue.prevVar = compatibleOptions[0].code;
          }else if(v.optional){
            defValue.src = null;
          }else{
            defValue.src = "def";
          }
        }else if(v.optional){
          defValue.src = null;
        }else{
          defValue.src = "def";
        }
        return defValue;
      });

      //check for incompatibleSiblingInherited and fix default for compatibility
      for (let i = defaultSettings.length-1; i > 0 ; i--) {
        if(defaultSettings[i].src == "prev"){
          const varDef = _.findWhere(def.in, {code: defaultSettings[i].code})
          if(varDef.incompatibleSiblingInherited){
            incompatSiblingCheck: for (let j = 0; j < varDef.incompatibleSiblingInherited.length; j++) {
              const incompatibleCheckVar = _.findWhere(defaultSettings, {code: varDef.incompatibleSiblingInherited[j]});
              if(incompatibleCheckVar.src == "prev"){
                if(varDef.optional){
                  defaultSettings[i].src = null;
                  delete defaultSettings[i].prevVar;
                  break incompatSiblingCheck;
                }else{
                  defaultSettings[i].src = "def";
                  delete defaultSettings[i].prevVar;
                  break incompatSiblingCheck;
                }
              }
            }
          }
        }
      }

      return defaultSettings;
    }
  },
  warnMultipleSteps: _.throttle(function(stepName){
    if(Meteor.isClient){
      import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
        toastr.error(Locale.translate('wf_warn_multiple_steps', {stepName: stepName}));
      });
    }else{
      console.log(Locale.translate('wf_warn_multiple_steps', {stepName: stepName}))
    }
  }, 1500),
  getLastDefinedValue: function(steps, step, varCode){ // returns the last value defined. Typically a typeId or a dataId
    const variable = _.findWhere(step.in, {code: varCode});
    if(variable){
      if(variable.src == "def"){ // value is defined here
        return variable[_.findWhere(WorkflowConfig.getWorkflowStepDefinition(step.stepType).in, {code: variable.code}).dbCode];
      }else if(variable.src == "prev"){
        if(variable.prevVarStepId){ // value comes from linked step
          return WorkflowConfig.getLastDefinedValue(steps, _.findWhere(steps, {_id: variable.prevVarStepId}), variable.prevVar);
        }else{ // check previous steps
          let result = null;
          const prevSteps = _.where(steps, {next: step._id});
          for (let i = 0; i < prevSteps.length; i++) {
            const tmpResult = WorkflowConfig.getLastDefinedValue(steps, prevSteps[i], variable.prevVar);
            if(!result){
              result = tmpResult;
            }else if (result != tmpResult){
              WorkflowConfig.warnMultipleSteps(step.name);
              return null;
            }
          }
          return result;
        }
      }
    }else if(Meteor.isDevelopment){
      console.log("getLastDefinedValue - no variable", steps, step,varCode);
    }
  },
  getInVars: function(run, step, stepDef){
    const inVars = {}
    SimLog.debug("=========== BUILD INVARS ==========", run, step, stepDef);
    for (let i = 0; i < stepDef.in.length; i++) {
      const variable = _.findWhere(step.in, {code: stepDef.in[i].code});
      if(variable){
        if(variable.src == "prev"){
          if(variable.prevVarStepId){
            const prevStep = WorkflowSteps.findOne(variable.prevVarStepId, {fields: {stepType: 1}});
            if(prevStep){
              const prevStepDef = WorkflowConfig.getWorkflowStepDefinition(prevStep.stepType);
              if(prevStepDef){
                const prevVar = _.findWhere(prevStepDef.out, {code: variable.prevVar});
                inVars[stepDef.in[i].dbCode] = run[variable.prevVarStepId][prevVar.dbCode];
              }
            }
          }else{
            const prevStep = WorkflowSteps.findOne(run.prevStep, {fields: {stepType: 1}});
            if(prevStep){
              const prevStepDef = WorkflowConfig.getWorkflowStepDefinition(prevStep.stepType);
              if(prevStepDef){
                const prevVar = _.findWhere(prevStepDef.out, {code: variable.prevVar});
                inVars[stepDef.in[i].dbCode] = run[run.prevStep][prevVar.dbCode];
              }
            }
          }
        }else if(variable.src == "def"){
          inVars[stepDef.in[i].dbCode] = variable[stepDef.in[i].dbCode];
        }
      }else if(Meteor.isDevelopment){
        console.log("getInVars - no variable", run, step, stepDef);
      }
    }
    SimLog.debug("===== inVars - OUT ===== ", inVars);
    return inVars;
  },
}

if(Meteor.isClient){
  Template.registerHelper("WorkflowConfig", function(){
    return WorkflowConfig;
  });
}
