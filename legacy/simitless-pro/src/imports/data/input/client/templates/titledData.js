import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { Types } from '/imports/database/collections/types.js';
import loadCSSandPrint from '/imports/tools/loadCSSandPrint.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/data/input/client/templates/displayValueLoader.js';
import '/imports/data/input/client/templates/createDataButton.js';
import '/imports/data/graph/client/graphButtonData.js';
import '/imports/app/licence/client/licenceSnipet.js';
import '/imports/data/export/client/exportData.js';
import '/imports/data/perspective/client/perspectivesManagement.js';
import '/imports/app/client/appaccess.js';
import '/imports/tools/client/templateImport/';
import './searchedData.js';
import './filterExplain.js';
import './listType.js';
import './titledData.html';
import './titledData.css';

//console.log("LOAD titledData.js");

Template.titledData.onCreated(function() {
  const instance = this;
  instance.showFilters = new ReactiveVar(false);
  instance.overrideDisplayType = new ReactiveVar({as: instance.data.type.as, auto: instance.data.type.auto});
  instance.showMoreOptions = new ReactiveVar(false);

  instance.autorun(()=>{
    const context = Template.currentData();
    const overrideDisplay = instance.overrideDisplayType.get();
    if(instance.showFilters.curValue){ // if open, maintain it open
      instance.showFilters.set(instance.showFilters.curValue);
    }else{
      if(rwindow.screen('lte', 'small')){
        instance.showFilters.set((!context.parent && (!!context.search.text || !!context.search.ids || !!(context.search.filter && context.search.filter.length > 0)))); // false or if there is content in the filters
      }else{
        if(overrideDisplay && overrideDisplay.overriddenDisplayType && context.type.tab && (context.search.filter && context.search.filter.length > 0) && context.search.embedded == "tab"){
          instance.showFilters.set(true);
        }else{
          instance.showFilters.set(!context.parent && (!!context.listItAll || (!!context.selectMode || !!context.search.text || !!context.search.ids || !(context.search.filter && context.search.filter.length > 0)) && !(context.type.direct && context.type.direct.length > 0)));
        }
      }
    }
  });


  /////// ---> reset is necessary as Blaze recycles templates some times and just changes data
  instance.previousSetTypeId = null; //memorize last type ID so that the display resets only when the type change
  instance.autorun(()=>{
    const context = Template.currentData();
    if(instance.previousSetTypeId != context.type._id){
      instance.previousSetTypeId = context.type._id;
      instance.overrideDisplayType.set({as: context.type.as, auto: context.type.auto});
    }
  });

});

Template.titledData.helpers({
  enhancedContext: function(context){
    const instance = Template.instance();
    const newContext = _.clone(context); // clone to avoid back propagation
    newContext.hideFilters = !instance.showFilters.get();
    if(context.selectMode){
      newContext.type = _.extend({}, newContext.type, {as: "table"})
    }else if(instance.overrideDisplayType.get()) newContext.type = _.extend({}, newContext.type, instance.overrideDisplayType.get());
    return newContext;
  },
  overrideCallback: function(){
    const template = Template.instance();
    return {
      callback: function(override){
        template.overrideDisplayType.set(_.extend({overriddenDisplayType: true}, override));
      }
    }
  },
  removeCallback: function(currentSelection){
    return {
      remove: function(value){
        currentSelection.pull(value);
      }
    }
  },
});

Template.titledData.events({
  "click .event_popupinfo": async function(event, template){
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.infoPopup(this.parent, this.type, this.app); // object, type, app
  },
  "click .event_popuphelp": async function(event, template){
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.helpPopup(this.parent, this.type, this.app); // current object {type, value, parent}
  },
  "click .event_popupqr": async function(event, template){
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.qrPopup(); // current object {type, value, parent}
  },
  "click .event_showFilters": function(event, template){
    stopEvent(event, template, this);
    template.showFilters.toggle();
  },
  'click .event_printPage': function (event, template) {
    stopEvent(event, template, this);
    loadCSSandPrint();
  },
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+template.data.type._id});
    // ((template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && template.data.type.prts[0]) || )
  },
  'click .event_showMoreOptions': function(event, template){
    stopEvent(event, template, this);
    template.showMoreOptions.toggle();
  },
  'click .event_comitMultiSelection': function(event, template){
    stopEvent(event, template, this);
    template.data.selectCallbacks.comitMultiSelection();
  },
  'click .event_emptySelection': function(event, template){
    stopEvent(event, template, this);
    template.data.selectCallbacks.select(null);
  },
  'click .event_cancelSelection': function(event, template){
    stopEvent(event, template, this);
    template.data.selectCallbacks.cancelSelection();
  },
  'click .event_resetSelection': function(event, template){
    stopEvent(event, template, this);
    template.data.selectCallbacks.resetSelection();
  }
});


Template.overrideTypeSettings.helpers({
  eligibleDisplayAs: function(objectType, type){
    if(objectType.autofields && objectType.autofields.length > 0){
      const potentialFieldsContent = {};
      const potentialFields = [];
      for (let i = 0; i < objectType.autofields.length; i++) {
        const autofield = objectType.autofields[i];
        if(autofield.req){
          const eligibleFields = type && type.sub && Types.find({_id: {$in: type.sub}, as: (_.isArray(autofield.as))? {$in: autofield.as}: autofield.as}, {fields: {_id: 1, link: 1}}).fetch();
          if(eligibleFields && eligibleFields.length > 0){
            let isLink = false;
            if(_.isArray(autofield.as)){
              for (let k = 0; k < autofield.as.length; k++) {
                isLink = SystemFields.isFieldType(autofield.as[k], 'link');
                if(isLink) break;
              }
            }else{
              isLink = SystemFields.isFieldType(autofield.as, 'link');
            }

            for (let j = 0; j < eligibleFields.length; j++) {
              const field = eligibleFields[j];
              if((isLink && field.link == type._id) || !isLink){
                if(!potentialFieldsContent[autofield.auto]){ // if there are none yet, initialize
                  potentialFieldsContent[autofield.auto] = [];
                  potentialFields.push(autofield.auto);
                }
                potentialFieldsContent[autofield.auto].push(field._id);
              }
            }
          }else{
            return null;
          }
        }
      }
      // eligible, let's combine fields
      const auto = [];
      const max = potentialFields.length-1;
      function combine(obj, i) {
        if(potentialFieldsContent && potentialFieldsContent[potentialFields[i]] && potentialFieldsContent[potentialFields[i]].length > 0){
          for(let j=0, l=potentialFieldsContent[potentialFields[i]].length; j<l; j++) {
            const res = _.clone(obj); // clone arr
            res[potentialFields[i]] = potentialFieldsContent[potentialFields[i]][j];
            if(i == max) auto.push({as: objectType.code, auto: res});
            else combine(res, i+1);
          }
        }
      }
      combine({}, 0);

      // for (let j = 0; j < potentialFields.length; j++) {
      //   for (let k = 0; k < potentialFieldsContent[potentialFields[j]].length; k++) {
      //     const oneAuto = {as: objectType.code, auto: {}};
      //     oneAuto.auto[potentialFields[j]] = potentialFieldsContent[potentialFields[j]][k]
      //     auto.push(oneAuto);
      //   }
      // }
      if(auto.length > 0){
        return auto;
      }else return null;
    }
    return [{as: objectType.code, auto: {}}]; // return empty field as there's no
  },
});

Template.overrideTypeEvent.helpers({
  isActive: function(type, eligible, objectType, currentOverride){
    console.log("isActive", {type, eligible, objectType, currentOverride});
    return type.as == eligible.as && type.auto && _.reduce(_.keys(eligible.auto), (memo, k)=>{
      return memo && eligible.auto[k] == type.auto[k]
    }, true);
  },
  isSame: function(currentOrType, eligible){
    return currentOrType && eligible && currentOrType.as == eligible.as
        && ((_.isEmpty(currentOrType.auto) && _.isEmpty(eligible.auto))
          || (currentOrType.auto && _.reduce(_.keys(eligible.auto), (memo, k)=>{
              return memo && eligible.auto[k] == currentOrType.auto[k]
            }, true)));
  },
});

Template.overrideTypeEvent.events({
  'click .event_overrideDisplayType': function(event, template){
    stopEvent(event, template, this);
    template.data.override.callback(template.data.eligible);
    template.$('.show').removeClass('show');  // $('.dropdown-menu.show') ??
  }
});
