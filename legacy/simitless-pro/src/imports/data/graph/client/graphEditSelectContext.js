import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import { cardStackSlideNextTypes, cardStackSlidePreviousTypes } from '/imports/tools/client/cardStack/cardStack.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import '/imports/tools/client/transition/transition.js';
import './graphEditSelectContext.html';
import './graphEditSelectContext.css';
import '/imports/style/icon-toggle.css';

//console.log("LOAD graphEditSelectContext.js");

Template.graphTypeSelectCardPiles.onCreated(function(){
  this.scrollTypeIndex = new ReactiveVar(0);
  this.typeExtended = new ReactiveVar(null);

  this.autorun(() => {
    if(this.data.types && this.data.graph.typeId){
      const selectedType = Types.findOne({_id: this.data.graph.typeId},{ fields: {prts: 1}});
      if(selectedType && selectedType.prts){
        const selected = _.union(this.data.types.map((t)=>{return t._id;}), selectedType.prts);
        if(selected.length >0){
          this.typeExtended.set(selected[0]);
        }
      }
    }
  });

  this.autorun(() => {
    const scroll = this.scrollTypeIndex.get();
    this.typeExtended.set(null);
  });
});

Template.graphTypeSelectCardPiles.helpers({
  typeIndex: function(modifier){
    if(modifier)
      return Template.instance().scrollTypeIndex.get()+modifier;
    else return Template.instance().scrollTypeIndex.get();
  },
  typeExtended: function(){
    return Template.instance().typeExtended.get();
  },
  getTypeExtendedSub: function(){
    const typeExtended = Template.instance().typeExtended;
    if(typeExtended.get()){
      const type = Types.findOne({_id: typeExtended.get()});
      if(type && type.sub && _.isArray(type.sub)){
        SimLog.findIn(type.sub, SystemFields.getListOfObjectFields());
        return Types.find({_id: {$in: type.sub}, as: {$in: SystemFields.getListOfObjectFields()}}).fetch();
      }
    }
  },
  extendCallback: function(){
    const typeExtended = Template.instance().typeExtended;
    return function(typeId){
      if(typeExtended.get() == typeId){
        typeExtended.set(null);
      }else{
        typeExtended.set(typeId);
      }
    };
  }
});

Template.graphTypeSelectCardPiles.events({
  'click .event_nextTypes': cardStackSlideNextTypes,
  'click .event_previousTypes': cardStackSlidePreviousTypes
});


Template.graphTypeSelectCardStack.helpers({
  hasSelectedChild: function(selectedId, typeId){
    const selected = Types.findOne(selectedId);
    return selected && selected.prts && !!~selected.prts.indexOf(typeId);
  }
});


Template.graphTypeSelectCardStack.events({
  'click .event_extendType': function(event, template){
    stopEvent(event, template, this);
    template.data.extend(template.data.type._id);
  },
  'click .event_selectData': function(event, template){
    stopEvent(event, template, this);
    if (template.data.typeId != this.type._id) {
      if(template.data.series.count()>0){
        new Confirmation({
          message: Locale.translate('data_type_change'),
          title: Locale.translate('data_type_change_title'),
          cancelText: Locale.translate('button_cancel'),
          okText: Locale.translate('data_type_change_label'),
          success: true // whether the button should be green or red
        }, (valid) => {
          if (valid) {
            template.data.series.forEach((serie)=>{
              Meteor.callWithLock("removeGraphSerie", serie._id, processErrorLoc(79));
            });
            Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "typeId", this.type._id, (error)=>{
              if(!processError(error,80)){
                Router.go("/a/"+template.data.app.urlid+"/graph/"+template.data.graph._id+"/edit/select");
              }
            });
          }
        });
      }else{
        Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "typeId", this.type._id, (error)=>{
          if(!processError(error,81)){
            Router.go("/a/"+template.data.app.urlid+"/graph/"+template.data.graph._id+"/edit/select");
          }
        });
      }
    }
  }
});
