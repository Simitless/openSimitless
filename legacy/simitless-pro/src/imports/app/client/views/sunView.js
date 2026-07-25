import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Quotas } from '/imports/tools/quotas/';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { AppViewsEvents } from './appViewsEvents.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { scrollTo } from '/imports/tools/client/scroll.js';
import { Random } from 'meteor/random';
import { Types } from '/imports/database/collections/types.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { cardStackSlideNextTypes, cardStackSlidePreviousTypes } from '/imports/tools/client/cardStack/cardStack.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/tools/client/transition/transition.js';
import '/imports/tools/client/templateImport/';
import './sunView.html';
import './sunView.css';
import '/imports/style/imageEffects.css';
import '/imports/style/roundButtons.css';
import '/imports/style/textOverflow.css';
import '/imports/style/icon-toggle.css';

//console.log("LOAD sunView.js");

Template.sunView.onCreated(function(){
  this.showSell = new ReactiveVar(false);
});

Template.sunView.helpers({
  showSell: function(){
    return Template.instance().showSell.get();
  },
});

Template.sunView.events(_.extend({}, AppViewsEvents, {
  'click .event_toggleSell': function(event, template){
    stopEvent(event, template, this);
    template.showSell.toggle();

    if(template.showSell.get()){
      Meteor.setTimeout(function(){
        SimLog.timeout(14);
        scrollTo(".target_sellScroll", 500, "easeInOut");
      },500);
    }
  },
  'click .event_goToAppEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "app"});
  },
}));


Template.sunViewCardPiles.onCreated(function(){
  this.scrollTypeIndex = new ReactiveVar(0);
  this.typeExtended = new ReactiveVar(null);

  this.autorun(() => {
    const scroll = this.scrollTypeIndex.get();
    this.typeExtended.set(null);
  });
});

Template.sunViewCardPiles.helpers({
  typeIndex: function(modifier){
    if(modifier)
      return Template.instance().scrollTypeIndex.get()+modifier;
    else return Template.instance().scrollTypeIndex.get();
  },
  position: function(index, tot){
    if(tot%3 == 0 || index < (tot-tot%3)){
      return "sunCardStack-index-"+(index%3)+" sunCardStack-cap-3";
    }else if(tot%3 == 2){
      return "sunCardStack-index-"+(index%3)+" sunCardStack-cap-2";
    }else{ //tot%3 == 1
      return "sunCardStack-index-0 sunCardStack-cap-1";
    }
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

Template.sunViewCardPiles.events({
  'click .event_nextTypes': cardStackSlideNextTypes,
  'click .event_previousTypes': cardStackSlidePreviousTypes,
  'click .event_goToAppEditType': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type"});
  },
});


Template.sunViewCardStack.onCreated(function(){
  this.publicationId = "typeSunviewPreviewData_"+Random.id();
  Meteor.subscribeTemplate(this, "type.data.list",
    this.publicationId, // publicationId
    this.data.type._id, //typeId
    (this.data.parent && this.data.parent._id) ? this.data.parent._id : null, // parentId
    null, //text
    null, //ids
    null, //skip
    5, //limit
    null, //sort
    null, // filters
    Locale.getLanguage() //lang
  );
});

Template.sunViewCardStack.helpers({
  getData: (type)=>{
    return DataManager.getCollection(type._id).find({
      typeId: type._id,
      [Template.instance().publicationId]: true
    }, {
      sort: FilterTools.defaultSortFilter,
      limit: 5
    }).fetch();
  }
});

Template.sunViewCardStack.events(_.extend({}, AppViewsEvents, {
  'click .event_extendType': function(event, template){
    stopEvent(event, template, this);
    template.data.extend(template.data.type._id);
  },
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+template.data.type._id+".details"});
  },
  'click .event_openDataDetailsPopup': function (event, template) {
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: template.data.type,
      dataId: this.data._id,
      mode: Router.getQueryParam('mode') || (template.data.type && template.data.type.popMode) || 'view',
    });
  },
}));
