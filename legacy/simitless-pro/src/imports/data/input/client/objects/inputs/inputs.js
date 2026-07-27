import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/client/templateImport/';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
import '/imports/data/input/client/templates/filterExplain.js';
import '/imports/data/input/client/templates/progressDataMigration.js';
import '/imports/data/calculation/client/calcExplain.js';
import '/imports/tools/client/validationColors/';
import '/imports/data/input/client/tools/wrapInputSpacers.js';
import '/imports/components/client/renderPopover.js';
import './inputs.html';

//console.log("LOAD inputs.js");

const MAX_FIELD_SIZE = 1048576*2; //2MB

console.debugValidation = false;

const throttledValidateValue = _.debounce(async function(template, parent, type, value){
  if(SystemFields.isArrayField(type.as)){
    if(value && value.length > 0){
      const valid = {unique: true, constr: true, valueConstr: true, overall: true};
      for(let i=0; i< value.length; i++){
        valid.unique = await FilterTools.validateUniqueness(type, parent._id, value);
        valid.constr = FilterTools.validateConstraints(type, value[i]);
        valid.valueConstr =  FilterTools.validateValueConstraints(parent, type, value[i]);
        valid.overall = valid.unique && valid.constr && valid.valueConstr;
        if(!valid.overall) break; // not valid, stop checking further values
      }
      if(console.debugValidation && !valid.overall) console.log("VAL", 1, valid, {parent, type, value});
      template.validated.set(valid.overall);
    }else{
      const valid = {unique: true, constr: true, valueConstr: true, overall: true}
      valid.unique = await FilterTools.validateUniqueness(type, parent._id, null);
      valid.constr = FilterTools.validateConstraints(type, null);
      valid.valueConstr =  FilterTools.validateValueConstraints(parent, type, null);
      valid.overall = valid.unique && valid.constr && valid.valueConstr;
      if(console.debugValidation && !valid.overall) console.log("VAL", 2, valid, {parent, type, value});
      template.validated.set(valid.overall);
    }
  }else{
    const valid = {unique: true, constr: true, valueConstr: true, overall: true};
    valid.unique = await FilterTools.validateUniqueness(type, parent._id, value);
    valid.constr = FilterTools.validateConstraints(type, value);
    valid.valueConstr =  FilterTools.validateValueConstraints(parent, type, value);
    valid.overall = valid.unique && valid.constr && valid.valueConstr;
    if(console.debugValidation && !valid.overall) console.log("VAL", 3, valid, {parent, type, value});
    template.validated.set(valid.overall);
  }
}, 500);


Template.inputs.onCreated(function(){
  const template = this;
  template.validated = new ReactiveVar("loading");
  template.tempValue = new ReactiveVar();
  template.displayInput = new ReactiveVar(true);

  template.autorun(() => {
    const context = Template.currentData();
    if(template.displayInput.get()){
      if(SystemFields.isArrayField(context.type.as)){
        if(context.value && context.value.length > 0){
          template.tempValue.set(context.value[context.value.length-1]);
        }else{
          template.tempValue.set();
        }
      }else{
        template.tempValue.set(context.value);
      }
    }
  });

  template.autorun(async ()=>{
    const context = Template.currentData();
    if(template.displayInput.get()){
      throttledValidateValue(template, context.parent, context.type, context.value);
    }
  });
});

Template.inputs.helpers({
  editContext: function(app, type, value, parent, inline, editable, short, fieldId){
    const instance = Template.instance();
    const context = { app, type, value, parent, inline, editable, short, fieldId};

    if(editable){
      context.kickback = {};
      if(SystemFields.isArrayField(type.as)){
        context.kickback.add = async function(newValue, uniqueFlag){
          // console.log("KICKBACK ADD", newValue, uniqueFlag);
          const recordableValue = (TypeCheck.isNumber(newValue) && SystemFields.isNumericField(type.as))? parseFloat(newValue): newValue;
          instance.tempValue.set(recordableValue);
          const validated = await FilterTools.validateUniqueness(type, parent._id, recordableValue) && FilterTools.validateConstraints(type, recordableValue) && FilterTools.validateValueConstraints(parent, type, recordableValue); // validate if there's constraints
          instance.validated.set(validated);
          if(validated){ // check and update if validated
            if (parent._id && (!uniqueFlag || !(parent[type._id]) || (parent[type._id] && !~parent[type._id].indexOf(recordableValue)))) { //check that the object does exists
              if(((parent[type._id] && parent[type._id].length > 0 && parent[type._id].join('').length || 0) + recordableValue.length) > MAX_FIELD_SIZE){
                import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
                  toastr.warning(Locale.translate('data_too_big'), Locale.translate('data_fields_input_conflicts_data_not_saved'));
                });
              }else{
                const ensureDataTypeCreationOnClient = DataManager.getCollection(parent.typeId); // https://github.com/meteor/meteor/issues/3025
                try{
                  await Meteor.callWithLockAsync("addData", parent.typeId, parent._id, type._id, recordableValue, !!uniqueFlag);
                }catch(error){
                  processError(error,172);
                }
              }
            }
          }
        };
        context.kickback.remove = async function(newValue){
          if(parent._id && !!~parent[type._id].indexOf(newValue)) { //TODO check if necessary to check again here
            const ensureDataTypeCreationOnClient = DataManager.getCollection(parent.typeId); // https://github.com/meteor/meteor/issues/3025
            try{
              await Meteor.callWithLockAsync("removeData", parent.typeId, parent._id, type._id, (TypeCheck.isNumber(newValue) && SystemFields.isNumericField(type.as))? parseFloat(newValue): newValue);
            }catch(error){
              processError(error,173);
            }
          }
        };
        context.kickback.set = async function(newValue){
          const array = (_.isArray(newValue) && newValue) || [newValue];
          if (parent._id) { //check that the object does exists //TODO check if necessary to check again here
            instance.tempValue.set(array);
            let validated = true;
            for (var i = 0; i < array.length; i++) {
              if(validated){
                const oneValue = array[i];
                const recordableValue = (TypeCheck.isNumber(oneValue) && SystemFields.isNumericField(type.as))? parseFloat(oneValue): oneValue;
                // validated & -> validated is necesarily true here
                if(oneValue != recordableValue) array[i] = recordableValue; // replace the correctly parsed number in the array if it was parsed (/different from provided value)
                validated = await FilterTools.validateUniqueness(type, parent._id, newValue) && FilterTools.validateConstraints(type, recordableValue) && FilterTools.validateValueConstraints(parent, type, recordableValue); // validate if there's constraints
              }else break;
            }
            instance.validated.set(validated);
            if(validated){ // check and update if validated
              if(((array && array.join('').length || 0)) > MAX_FIELD_SIZE){
                import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
                  toastr.warning(Locale.translate('data_too_big'), Locale.translate('data_fields_input_conflicts_data_not_saved'));
                });
              }else{
                const ensureDataTypeCreationOnClient = DataManager.getCollection(parent.typeId); // https://github.com/meteor/meteor/issues/3025
                try{
                  await Meteor.callWithLockAsync("updateData", "MCUD7", parent.typeId, parent._id, type._id, array);
                }catch(error){
                  processError(error,457);
                }
              }
            }
          }
        };
      }else{
        context.kickback.update = async function(newValue){
          // console.log("KICKBACK UPDATE", parent, type, newValue);
          if(parent._id) { //check that the object does exists
            const recordableValue = (TypeCheck.isNumber(newValue) && SystemFields.isNumericField(type.as))? parseFloat(newValue): newValue;

            if(parent[type._id] !== recordableValue) {
              // console.log("updating data", parent[type._id], "different from", recordableValue);
              instance.tempValue.set(recordableValue);
              const validated = await FilterTools.validateUniqueness(type, parent._id, recordableValue) && FilterTools.validateConstraints(type, recordableValue) && FilterTools.validateValueConstraints(parent, type, recordableValue); // validate if there's constraints
              instance.validated.set(validated);
              if(validated){ // check and update if validated
                if(((recordableValue && JSON.stringify(recordableValue) || "").length || 0) > MAX_FIELD_SIZE){
                  import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
                    toastr.warning(Locale.translate('data_too_big'), Locale.translate('data_fields_input_conflicts_data_not_saved'));
                  });
                }else{
                  const ensureDataTypeCreationOnClient = DataManager.getCollection(parent.typeId); // https://github.com/meteor/meteor/issues/3025
                  try{
                    await Meteor.callWithLockAsync("updateData", "MCUD8", parent.typeId, parent._id, type._id, recordableValue);
                  }catch(error){
                    processError(error,174);
                  }
                }
              }
            }
            // else{
            //   console.log("identical values, ignore recording");
            // }
          }
        };
      }
    }

    return context;
  },
  textValueOnly: function(value){
    if(_.isArray(value))
      return value.join(", ");
    else if (_.isObject(value)){
      if(value.name)
        return value.name; // files
      else
        return JSON.stringify(value); // other objects TODO  should be replaced by a better value as they come up
    }else if(_.isNull(value) || _.isUndefined(value))
      return "";
    else return value;
  }
});


Template.inputs.events({
  'click .event_popupinfo': async function(event, template){
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.infoPopup(template.data.parent, template.data.type, template.data.app); // object, type, app
    template.$('.show').removeClass('show');
  },
  'click .event_popuphelp': async function(event, template){
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.helpPopup(template.data.parent, template.data.type, template.data.app); // current object {type, value, parent}
    template.$('.show').removeClass('show');
  },
  'click .event_popupqr': async function(event, template){
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.qrPopup(); // current object {type, value, parent}
    template.$('.show').removeClass('show');
  },
  'click .event_popupStats': async function(event, template){
    stopEvent(event, template, this);
    const {default: importModule} = await import('/imports/tools/client/templateImport/dynamicImportsRegistry.js');
    await importModule('stats');
    const { Popups } = await import('/imports/tools/client/popups/');
      // current object {type, value, parent}

    await Popups.template(Template.dataStats, {
      data: {
        app: template.data.app,
        type: template.data.type,
        values: [template.data.parent[template.data.type._id]],
      }, width: 'medium', closeTxt: Locale.translate('done')
    });
    template.$('.show').removeClass('show');
  },
  "click .event_resetValue": function(event, template){
    stopEvent(event, template, this);
    template.displayInput.set(false); // Destroy the input template
    Meteor.setTimeout(()=>{
      template.displayInput.set(true); // re-draw the input
    },250);
  },
  'click .event_recalculateData': function(event, template){
    stopEvent(event, template, this);
    var button = template.$(".event_recalculateData");
    var prevButtonContent = deactivatebutton(button);

    Meteor.callWithLock("forceRecalculateData", template.data.type._id, template.data.parent._id, (error, result) => {
      processError(error,175);
      reactivatebutton(button, prevButtonContent);
      template.$('.show').removeClass('show');
    });
  },
  'click .event_quickEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+template.data.type._id});
    template.$('.show').removeClass('show');
  },
  'click .event_openHistory': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({history: "data_"+template.data.type.prts[template.data.type.prts.length -1]+"."+template.data.parent._id+"."+template.data.type._id});
    template.$('.show').removeClass('show');
  },
	'click .event_explainConstraints': async function(event, template){
		stopEvent(event, template, this);
    const [{ FilterTools }, bootbox] = await Promise.all([
      import('/imports/data/input/filterTools.js'),
      import('bootbox')
    ]);
		bootbox.dialog({
			message: FilterTools.explainConstraints(template.data.type),
			backdrop: undefined,
			onEscape: true,
			size: "medium"
		});
	}
});
