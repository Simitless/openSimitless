import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { inventory, inventoryCategories } from '../calculationInventory.js';

//console.log("LOAD calculations.js");

Locale.addSource('formula'); // import calculation language file

// calcTools stubs only, for client side (no need to transfer all calculation libraries)
export const CalcTools = {  // import { CalcTools } from '/imports/data/calculation/client/calculations.js';
  inventory,
  inventoryCategories,
  getFunctionDetails(key){
    return _.findWhere(CalcTools.inventory, {key:key});
  },
  explainCalc: function(type){
    let expl = ""
    //formula
    if(type.formula && type.formula.length > 0){
      expl += "<h3>"+Locale.translate('calc_title_calculation')+"</h3>"
      expl += "<ul>";
      const startNodeId = _.findWhere(type.formula,{root: true}).id;
      expl += CalcTools.explainNodeCalc(type.formula, startNodeId);
      expl += "</ul>";
      expl += "<br>";
    }

    return expl;
  },
  explainNodeCalc: function(formula, formulaStep){
    if(formula){
      let expl = "<li>";
      const node = _.findWhere(formula,{id: formulaStep});
      if(node){
        const calcDef = _.findWhere(CalcTools.inventory, {key: node.op});
        SimLog.debug("nodeCalc", formula, formulaStep, node);
        if(!!~["field","object","objects"].indexOf(node.op)){ // if field with a type
          const type = Types.findOne(node.typeId, {fields: {i18n: 1, appId: 1}});
          if(type){
            expl += Locale.field(type, 'name', Applications.findOne(type.appId));
          }else {
            expl += Locale.translate('calc_no_type_name');
          }
        }else if(node.op == "value"){
          expl += node.val;
        }else{
          expl += Locale.translate('calc_function_name_'+node.op);
        }
        if(node.elem && node.elem.length > 0){
          expl += "<ul>";
          for(let i=0; i<node.elem.length; i++){
            expl += CalcTools.explainNodeCalc(formula, node.elem[i]);
          }
          expl += "</ul>";
        }
        expl += "</li>";
        return expl;
      }else{
        return "<li>"+Locale.translate('calc_node_not_defined')+"</li>";
      }
    }else{
      return "<li>"+Locale.translate('calc_node_not_defined')+"</li>"
    }
  },
  displayArg: function(arg){
    if(!!arg){
      let val = "";
      if(_.isArray(arg)){
        val = arg.map((a) => {
          const v = Locale.translate('calc_arg_'+a)
          if(v == 'calc_arg_'+a) return a;
          else return v;
        }).join(", ");
      }else{
        val = Locale.translate('calc_arg_'+arg);
      }
      if(val == 'calc_arg_'+arg) return arg;
      else return val;
    }else{
      return "";
    }
  },
};


Template.registerHelper('CalcTools', function(){
  return CalcTools;
});
