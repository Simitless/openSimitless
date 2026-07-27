import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { CalcTools } from './calculations.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/data/calculation/client/calculationHistory.js';
import './newCalculationNode.js';
import './calculationEditor.html';
import './calculationEditor.css';

//console.log("LOAD calculationEditor.js");

Locale.addSource('formula');

Template.calculationEditor.onCreated(function(){
  this.lockRepeatCalc = new ReactiveVar(false);
});

Template.calculationEditor.helpers({
  rootItemId: function(type){
    const item = _.findWhere(type.formula, {root: true});
    if(item) return item.id;
  }
});

const lockRepeat = false;
Template.calculationEditor.events({
  'click .event_recalculateAll':  async function(event, template){
    stopEvent(event, template, this);
    if(!template.lockRepeatCalc.get()){
      template.lockRepeatCalc.set(true);
      const type = template.data.type;
      const app = template.data.app;

      const button = template.$(".event_recalculateAll");
      const prevButtonContent = deactivatebutton(button);

      if(type._id && type.prts && type.prts.length > 0){
        let done = false;
        Meteor.callWithLock("forceRecalculateAllDataOfType", type._id, type.prts[type.prts.length-1], (error, result) => {
          if(!processError(error, 372)){
            if(!done){
              done = true;
              reactivatebutton(button, prevButtonContent);
            }
            Meteor.setTimeout(async ()=>{ // give it a second so that the two messages are a bit separated in case the calculation is more than 350ms but not much more
              const {default: toastr} = await import('/imports/tools/client/toastr.js');
              toastr.success(Locale.translate('type_calc_refreshed', {type_name: Locale.field(type, 'name', app)}));
            }, 1000);

            Meteor.setTimeout(()=>{
              template.lockRepeatCalc.set(false);
            }, 10000);
          }
        });
        // warn if not over yet
        Meteor.setTimeout(async ()=>{
          if(!done){
            done = true;
            reactivatebutton(button, prevButtonContent);
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('type_calc_refreshing', {type_name: Locale.field(type, 'name', app)}));
          }
        }, 1000);
      }
    }else{
      const {default: toastr} = await import('/imports/tools/client/toastr.js');
      toastr.warning(Locale.translate('type_calc_refresh_tooltip'));
    }
  }
  // , 4000)
});


Template.calculationItem.helpers({
  specialTypeClass: function(currFn){
    return (currFn && currFn.op && !!~['objects','object','backlinks','parent','field', 'internalfield', 'metafield', 'value', 'search'].indexOf(currFn.op) && ("ce-" + currFn.op)) || "";
  },
  subCalc: function(app, type, id, item){ // build elements for each sub-element in the current function
    // console.log("subCalc", app, type, id, item);
    const def = CalcTools.getFunctionDetails(item.op);
    SimLog.debug("subCalc", type, id, item);
    const itemArgs = [];
    if(item && def.args){
      for(let i =0; i<def.args.length; i++){
        if(def.args[i] == "..."){ // if the item is an array
          if(item.elem){
            for(let j = i; j< item.elem.length; j++){ // get all the elements from the array
              itemArgs.push({
                app: app,
                type: type,
                parentId: id,
                id: item.elem[j],
                arg: def.args[i],
                // debug: "debug1-"+i+"-"+j
              });
            }
          }
          // add an empty object at the end of the object
          itemArgs.push({
            app: app,
            type: type,
            parentId: id,
            arg: def.args[i],
            // debug: "debug2-"+i
          });

        }else{ // the argument is not an array,
          if(item.elem && i<item.elem.length && item.elem[i]){ // if the item exists, give its id
            itemArgs.push({
              app: app,
              type: type,
              parentId: id,
              id: item.elem[i],
              argPosition: i,
              arg: def.args[i],
              // debug: "debug3-"+i
            });
          }else{ // the item does not exists, add a placeholder
            itemArgs.push({
              app: app,
              type: type,
              parentId: id,
              argPosition: i, // will be recorded in position i
              arg: def.args[i],
              // debug: "debug4-"+i
            });
          }
        }
      }
    }

    return itemArgs;
  },
});

Template.calculationItem.events({
  'click .ce-target, click .ce-name': _.throttle(async function(event, template){
    stopEvent(event, template, this);
    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(()=>{ reactiveContext.set(Template.currentData())});
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.newCalculationNode, {
      data: ()=>{
        const context = reactiveContext.get();
        if(context.id){
          return _.extend({}, context, {currFn: _.findWhere(context.type.formula, {id: context.id})});
        }else{
          return context;
        }
      }, width: "medium"
    });
  }, 2500),
});
