import { Template } from 'meteor/templating';
import { CalculationHistory } from '/imports/database/collections/calcHistory.js';
import { CalcTools } from './calculations.js';
// import { LocalPerspectives, SavedPerspectives } from '/imports/database/collections/perspectives.js';
import '/imports/data/input/client/templates/displayValueLoader.js';
import '/imports/data/calculation/client/calculationHistory.js';
import './calculationHistory.html';

Template.calculationHistory.onCreated(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    if(context.type && context.type._id){
      Meteor.subscribeTemplate(this, "calculation.history", context.type._id);
    }
  });
});


Template.calculationHistory.helpers({
  getCalculations: (typeId)=>{
    return CalculationHistory.find({},{sort: ['retain', 'asc']}).fetch();
  }
});
