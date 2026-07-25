import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { ReactiveDict } from 'meteor/reactive-dict';
import { Types } from '/imports/database/collections/types.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Random } from 'meteor/random';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/data/input/client/actions/bulkSelectControls.js';
import '/imports/data/input/client/objects/inputs/fields/commons/timezoneFieldWrapper.js';
import { getContrastYIQ, isDarkColor, isLightColor } from '/imports/tools/contrastColor.js';
import moment from 'moment-timezone';
import getColor from '/imports/tools/client/getColor.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { selectRecords } from '/imports/tools/client/selectRecords.js';
// import '/node_modules/fullcalendar/dist/fullcalendar.css';

import { Calendar } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import bootstrapPlugin from '@fullcalendar/bootstrap';
import timeGridPlugin from '@fullcalendar/timegrid';
import momentPlugin from '@fullcalendar/moment';
import momentTimezonePlugin from '@fullcalendar/moment-timezone';
// import '/node_modules/@fullcalendar/core/main.css';
// import '/node_modules/@fullcalendar/daygrid/main.css';
// import '/node_modules/@fullcalendar/timegrid/main.css';

import '/imports/tools/client/templateImport/';
import './calendar.html';
import './calendar.css';

//console.log("LOAD calendar.js");

export function calendarOnCreated(){
  const template = this;
  template.showTimezonePicker = new ReactiveVar(false);
  template.displayTimeZone = new ReactiveVar(moment.tz.guess());

  //organize the sorting
  template.colOnlyOneSort = new ReactiveVar(false);
  template.colSortExplicit = {};
  template.colSortOrder = {};
  template.colSortDirection = {};
  template.colHidden = {};
  template.limit = new ReactiveVar(10);

  if(template.data.selectMode){
    template.selectMode = new ReactiveVar(template.data.selectMode);
    template.selected = new ReactiveVar(template.data.selected);
    template.autorun(()=>{
      const context = Template.currentData();
      template.selectMode.set(context.selectMode);
      template.selected.set(context.selected);
    });
  }else{
    template.bulkSelectMode = new ReactiveVar(false);
    template.bulkSelected = new ReactiveVar([]);
    // template.dataCount = new ReactiveVar(0);
    // template.autorun(()=>{
    //   const context = Template.currentData();
    //   template.bulkSelectMode.set(template.bulkSelectMode.get() && (context.dataContent && ((context.dataContent.hasOwnProperty("length") && context.dataContent.length > 0) || (context.dataContent.count && context.dataContent.count() > 0)))); // hide bar if all data is deleted
    //   template.dataCount.set(context.dataContent && ((context.dataContent.hasOwnProperty("length") && context.dataContent.length) || (context.dataContent.count && context.dataContent.count())) || 0);
    // });
  }

  template.autorun(() => {
    const context = Template.currentData();
    if(context.search){
      if(context.search.limit && context.search.limit > 0){
        template.limit.set(context.search.limit);
      }
      if(template.calendar && template.calendar.gotoDate){ // only after initialization has been completed

        if(context.search.filter && context.search.filter.length > 0){
          const searchDateStart = _.findWhere(context.search.filter, {op: 'event_$gte', type: context.type.auto.eventdate});
          const searchDateEnd = _.findWhere(context.search.filter, {op: 'event_$lte', type: context.type.auto.eventdate});

          if(searchDateStart || searchDateEnd){
            const targetDate = (searchDateStart && searchDateEnd && searchDateStart.val && searchDateEnd.val) && moment(searchDateStart.val).add(moment(searchDateEnd.val).diff(moment(searchDateStart.val))/2).toISOString()
            || (searchDateStart && searchDateStart.val) || undefined;
            // console.log("SEARCH NEW DATE", template.currentStartISO, targetDate, template.currentEndISO, moment.duration(moment(searchDateEnd.val).diff(moment(searchDateStart.val))).humanize(), moment(searchDateStart.val).add(moment(searchDateEnd.val).diff(moment(searchDateStart.val))/2).toISOString());

            if((template.currentStartISO >= targetDate || targetDate >= template.currentEndISO)){ // unless the targetDate is within the current times
              template.calendar.gotoDate(targetDate);
            }
          }
        }
      }
    }
  });

  template.autorun(() =>{
    const context = Template.currentData();
    SimLog.findIn(context && context.type && context.type.sub, context && context.type && context.type.prts);
    const columnsSort = _.union(
      ((context && context.type && context.type.sub)? Types.find({ _id: {$in: context.type.sub}},{sort:{order: 1}}).map( (type) => { return type._id}):[]),
      ((context && context.type && context.type.prts)? Types.find({ _id: {$in: context.type.prts}}).map( (type) => { return type._id}):[]),
      ["displ", "on", "by", "mod", "modby"]
    );
    const parseSort = (context.search && context.search.sort)? context.search.sort : FilterTools.defaultSortFilter;
    template.colOnlyOneSort.set(parseSort.length <= 1);

    for(let s = 0; s < columnsSort.length; s++){
      let used = false;
      for(let t = 0; t < parseSort.length; t++){
        if(columnsSort[s] ==  parseSort[t][0]){
          template.colSortOrder[columnsSort[s]]? template.colSortOrder[columnsSort[s]].set(t): template.colSortOrder[columnsSort[s]] = new ReactiveVar(t);
          template.colSortExplicit[columnsSort[s]]? template.colSortExplicit[columnsSort[s]].set(true): template.colSortExplicit[columnsSort[s]] = new ReactiveVar(true);
          const colSortDirVal = (parseSort[t][1] == -1)? -1: (parseSort[t][1] == 1)? 1:  parseSort[t][1];
          template.colSortDirection[columnsSort[s]]? template.colSortDirection[columnsSort[s]].set(colSortDirVal) : template.colSortDirection[columnsSort[s]] = new ReactiveVar(colSortDirVal);
          used = true;
        }
      }
      if(!used){
        template.colSortOrder[columnsSort[s]]? template.colSortOrder[columnsSort[s]].set(parseSort.length + s): template.colSortOrder[columnsSort[s]] = new ReactiveVar(parseSort.length + s);
        template.colSortExplicit[columnsSort[s]]? template.colSortExplicit[columnsSort[s]].set((parseSort.length+s == 0) || false): template.colSortExplicit[columnsSort[s]] = new ReactiveVar((parseSort.length+s == 0) || false);
        template.colSortDirection[columnsSort[s]]? template.colSortDirection[columnsSort[s]].set(1) : template.colSortDirection[columnsSort[s]] = new ReactiveVar(1); // TODO change default based on type? (date -1, alpha 1, number 1,...)
      }
    }
  });

  template.autorun(()=>{
    const context = Template.currentData();
    SimLog.findIn(context && context && context.type.sub, context && context. type && context.type.prts);
    const columnsHidden = _.union(
      ((context && context.type && context.type.sub)?Types.find({ _id: {$in: context.type.sub}},{sort:{order: 1}}).map( (type) => { return type._id}):[]),
      ((context && context.type && context.type.prts)?Types.find({ _id: {$in: context.type.prts}}).map( (type) => { return type._id}):[]),
      ["displ", "on", "by", "mod", "modby"]
    );
    const parseColumns = (context.search && context.search.columns && context.search.columns.length> 0)? context.search.columns: ["displ"];

    for(let s = 0; s < columnsHidden.length; s++){
      let used = false;
      for(let t = 0; t < parseColumns.length; t++){
        if(columnsHidden[s] ==  parseColumns[t]){
          template.colHidden[columnsHidden[s]]? template.colHidden[columnsHidden[s]].set(true): template.colHidden[columnsHidden[s]] = new ReactiveVar(true);
          used = true;
        }
      }
      if(!used){
        template.colHidden[columnsHidden[s]]? template.colHidden[columnsHidden[s]].set(false): template.colHidden[columnsHidden[s]] = new ReactiveVar(false);
      }
    }
  });
};

Template.calendar.onCreated(calendarOnCreated);

export const calendarHelpers = {
  processTimeZoneName: (name) => { return s.replaceAll(s.replaceAll(name,'/',' / '), '_', ' '); },
  defaultLocaleZone: _.once(() => { return moment.tz.guess(); }),
  timeZoneOnly(value){
    if(value && _.isString(value)){
      return moment.tz(value, Template.instance().displayTimeZone.get()).format('zz');
    }
  },
  sameZones: (z1, z2) => {
    return z1 == z2;// TODO check for equivalent zones rather than just equal value
  },
  eventSetTimeZone: (instance) => {
    return {
      update: (value)=>{
        instance.displayTimeZone.set(value);
        instance.showTimezonePicker.set(false);
      },
      dismiss:()=>{
        instance.showTimezonePicker.set(false);
      }
    }
  }
};
Template.calendar.helpers(calendarHelpers);

export const calendarEvents = {
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type."+((template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && template.data.type.prts[0]) || template.data.type._id)});
  },
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.parent.typeId});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: template.data.parent._id,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: template.data.type.tab? template.data.type._id: null,
      pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
    });
  },
  'click .event_addToBulkSelect': function(event, template){
    stopEvent(event, template, this);
    template.data.bulkSelected.toggleInArray(template.data._id);
  },
  'click .event_enableBulkSelect': function(event, template){
    stopEvent(event, template, this);
    template.data.bulkSelectMode.toggle();

    // if(template.data.bulkSelectMode.get()){
    //   const selected = template.data.bulkSelected.get();
    //   console.log("ENABLE", selected, template.data.search.ids);
      // if(template.data.search && template.data.search.ids && template.data.search.ids.length > 0 && (!selected || selected.length <= 0)){
      //   template.data.bulkSelected.set(template.data.search.ids);
      // }
    // }
  },
  'click .event_changeTimeZone': function(event, template){
    stopEvent(event, template, this);
    template.showTimezonePicker.set(true);
  }
};
Template.calendar.events(calendarEvents);

export async function importCalendarLocale(lang){
  // console.log("importCalendarLocale", lang);
  switch(lang){
    case 'fr': const { default: frLocale } = await import('/node_modules/@fullcalendar/core/locales/fr.js'); return frLocale; break;
    case 'en-EU':
    case 'en-GB': const { default: engbLocale } = await import('/node_modules/@fullcalendar/core/locales/en-gb.js'); return engbLocale; break;
    case 'en': break;
  }
}

export function interpretCalendarLocale(lang){
  switch(lang){
    case 'fr-FR':
    case 'fr': return 'fr';

    case 'en-EU':
    case 'en-GB': return 'en-gb';

    case 'en':
    default: return 'en';
  }
}

// importCalendarLocale(Locale.getLanguage());

function dataToEvent(app, type, dataEvent, displayTimeZone){
  // console.log("dataEvent", dataEvent, displayTimeZone);
  if(type && type.auto && type.auto.eventdate && dataEvent[type.auto.eventdate]){
    const eventValue = dataEvent[type.auto.eventdate];
    if(eventValue.start && eventValue.duration){
      const evt = {
        id: dataEvent._id,
        title: parseOutHTML(dataEvent.displ), //' <i class="fas fa-eye text-success"></i> <i class="far fa-pencil-alt text-info"></i>'
        allDay: false,
        start: new Date(moment.tz(eventValue.start, displayTimeZone).format()),
        end: new Date(moment.tz(eventValue.end, displayTimeZone).format()),
        // overlap: true,
        //extendedProps
        originalData: {
          data: dataEvent,
          type: type,
          app: app,
        },
      };
      if(dataEvent.displc){
        const evtFontColor = getContrastYIQ(dataEvent.displc);
        evt.backgroundColor = dataEvent.displc;
        evt.borderColor = (dataEvent.displc && isLightColor(dataEvent.displc))? evtFontColor : dataEvent.displc;
        evt.textColor = evtFontColor;
        evt.color = evtFontColor;
      }
      return evt;
    }
  }
}

export function calendarOnRendered(overrideDefaults){
  const template = this;
  // console.log("calendar template", template);
  Meteor.defer(async ()=>{
    if(!template.data.inline && template.data.type.auto.eventdate){
      const localeModule = await importCalendarLocale(Locale.getLanguage()); // make sure it's all arrived before continuing (through cache), even though it's been called before.

      const modifyEvent = async(argts)=>{
        const {event, oldEvent, delta, revert, jsEvent} = argts;
        stopEvent(jsEvent, template, template.data);
        const context = event.extendedProps.originalData;

        //check that the object does exists and can edit
        if(context.data && context.data._id && SystemRoles.hasRight('edit', 'data', context.data, Meteor.user(), 458)){
          try{
            if(SystemRoles.hasRight('edit', 'data', context.data, Meteor.user(), 623)){
              if(template.data.type.auto && template.data.type.auto && template.data.type.auto.eventdate){
                const type = Types.findOne(template.data.type.auto.eventdate);
                const start = moment(event.start);
                const end = moment(event.end);
                const newValue = {
                  start: start.toISOString(),
                  duration: moment.duration(end.diff(start)).toISOString(),
                  end: end.toISOString()
                };

                if(await FilterTools.validateUniqueness(type, context.data._id, newValue) && FilterTools.validateConstraints(type, newValue) && FilterTools.validateValueConstraints(context.data, type, newValue)){ // check and update if validated
                  const currentValue = context.data[type._id];
                  if(!currentValue || (currentValue.start != newValue.start || currentValue.duration != newValue.duration)) {
                    const ensureDataTypeCreationOnClient = DataManager.getCollection(context.data.typeId); // https://github.com/meteor/meteor/issues/3025
                    await Meteor.callWithLockAsync("updateData", "MCUD5", context.data.typeId, context.data._id, type._id, newValue);
                    return; // prevent revert here as all went well so far, the rest is processed in the callback
                  }
                }
                revert();
              }
            }else{
              // user don't have edit rights
              revert();
            }
          }catch(error){
            processError(error,570);
            revert();
          }
        }else{
          revert();
        }
      };

      const selectEvent = async ({start, end, allDay, jsEvent, view}) => {
        if(SystemRoles.hasRight('create', 'data', template.data.type._id, Meteor.user(), 457)){
          // console.log("select", {start, end, allDay, jsEvent, view, data: template.data});
          const startHasTime = !allDay || !(start.getHours() == 0 && start.getMinutes() == 0 && start.getSeconds() == 0);
          const endHasTime = !allDay || !(end.getHours() == 0 && end.getMinutes() == 0 && end.getSeconds() == 0);
          const startMoment = moment((startHasTime)? start.toISOString(): (moment(start).format().split('T')[0] + 'T' + moment(moment().minute(Math.round(moment().minute()/15)*15).startOf('minute').toISOString()).format('HH:mm')));
          const differentDays = start.toISOString().split('T')[0] != end.toISOString().split('T')[0];
          const endMoment = (startHasTime || differentDays)? moment( end.toISOString()) : null;
          if(endMoment && differentDays) endMoment.subtract(1,'day');
          let duration = ((startHasTime || differentDays)? moment.duration(endMoment.diff(startMoment)) : null);
          if(!(duration && duration.asMinutes() > 0)){
            duration = moment.duration('PT30M');
          }
          const eventValue = {
            start: startMoment.toISOString(),
            duration: duration.toISOString(),
            end: startMoment.clone().add(duration).toISOString()
          };


          const app = template.data.app;
          const type =  template.data.type;
          const parentTypeId = type.prts && type.prts[type.prts.length-1] || null;
          const parentType = parentTypeId && Types.findOne({_id: parentTypeId}) || null;

          const ensureDataTypeCreationOnClient = [
            DataManager.getCollection(type._id),
            parentTypeId && DataManager.getCollection(parentTypeId)
          ];

          const selectMessage = Locale.translate('data_create_new_record_needs_parent', { parent_name: Locale.field(parentType, 'name', app), type_name: Locale.field(type, 'name', app)} )

          const parentId = template.data.parent && template.data.parent._id || parentTypeId && await selectRecords({appId: app._id, typeId: parentType._id, message: '<i class="fas fa-info-circle fa-lg"></i> '+selectMessage}) || null;

          // console.log("eventValue", {start, end, allDay, jsEvent, view, startMoment, duration, app, type, parentId, eventValue});

          if(!parentTypeId || parentTypeId && parentId){
            const { Popups } = await import('/imports/tools/client/popups/');
            const popup = await Popups.template(Template.createCalendarEvent, {
              data: {
                app, type, parentId,
                presetValues: {
                    [type.auto.eventdate]: eventValue
                }
              },
              width: "small"
            });
          }else{
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.warning(selectMessage, Locale.translate('canceled'));
          }
        }
      };
      const clickEvent = ({event, el, jsEvent, view}) => {
        stopEvent(jsEvent, template, template.data);
        const context = event.extendedProps.originalData;

        // console.log('eventClick', {event, jsEvent, view, args: arguments});
        goToEditRecord({
          app: context.app,
          type: context.type,
          dataId: context.data._id,
          mode: Router.getQueryParam('mode') || 'edit', // default to edition mode for calendar
          tab: context.type.tab? context.type._id: null,
        });
      };
      const datesSetFunction = ({view, startStr, endStr}) => {
        // console.log("DATES SET", view, startStr, endStr);
        template.currentStartISO = moment(startStr).startOf('day').toISOString();
        template.currentEndISO = moment(endStr).endOf('day').toISOString();

        // check if any thing is missing
        if(!(template.data.type.auto && template.data.type.auto && template.data.type.auto.eventdate)){
          console.warn("MISSING INFO in calendar viewRender", template.data);
        }else{
          // ensure a $and base container exists
          let currentFilters = template.data.search.filter;
          if(!currentFilters || (currentFilters && currentFilters.length == 0)) {
            currentFilters = [{
              id: 'start',
              op: '$and',
              ro: true,
              sub: []
            }];
          }else{
            // if there is something already but it's not an $and, wrap it
            for(let i = 0; i< currentFilters.length; i++){
              if(currentFilters[i].id == 'start'){
                if(currentFilters[i].op != '$and'){
                  const wrapId = "filt"+Random.id();
                  currentFilters[i].id = wrapId;
                  currentFilters.unshift({
                    id: 'start',
                    op: '$and',
                    ro: true,
                    sub: [wrapId]
                  });
                }else{ // correct $and start block, ensure readonly
                  currentFilters[i].ro = true;
                }
                break;
              }
            }
          }

          // $and base container established at template point
          let foundStart = false;
          let foundEnd = false;
          // try to find the start and end dates to modify them to match current calendar views
          for(let i = 0; i< currentFilters.length; i++){
            if(currentFilters[i].id == template.startFiltId){
              currentFilters[i].op = 'event_$gte'; // reset that as well, just in case
              currentFilters[i].ro = true; // ensure read only again
              currentFilters[i].type = template.data.type.auto.eventdate;
              currentFilters[i].val = template.currentStartISO;
              foundStart = true;
            }else if(currentFilters[i].id == template.endFiltId){
              currentFilters[i].op = 'event_$lte'; // reset that as well, just in case
              currentFilters[i].ro = true; // ensure read only again
              currentFilters[i].type = template.data.type.auto.eventdate;
              currentFilters[i].val = template.currentEndISO;
              foundEnd = true;
            }
            if(foundStart && foundEnd){
              break;
            }
          }

          // try to find the a start and end dates coming from another context, to avoid double filters, ,modify them to match current calendar views
          if(!foundStart || !foundEnd){
            for(let i = 0; i< currentFilters.length; i++){
              if(!foundStart && currentFilters[i].op == 'event_$gte' && currentFilters[i].type == template.data.type.auto.eventdate){
                currentFilters[i].ro = true; // ensure read only again
                currentFilters[i].val = template.currentStartISO;
                foundStart = true;
              }else if(!foundEnd && currentFilters[i].op == 'event_$lte' && currentFilters[i].type == template.data.type.auto.eventdate){
                currentFilters[i].ro = true; // ensure read only again
                currentFilters[i].val = template.currentEndISO;
                foundEnd = true;
              }
              if(foundStart && foundEnd){
                break;
              }
            }

            if(!foundStart){
              // create search node
              currentFilters.push({
                id: template.startFiltId,
                op: 'event_$gte',
                ro: true,
                type: template.data.type.auto.eventdate,
                val: template.currentEndISO,
              });

              // add it to the first block
              for(let i = 0; i< currentFilters.length; i++){
                if(currentFilters[i].id == 'start'){
                  if(!currentFilters[i].sub) currentFilters[i].sub = [];
                  currentFilters[i].sub.push(template.startFiltId);
                  break;
                }
              }
            }

            if(!foundEnd){
              // create search node
              currentFilters.push({
                id: template.endFiltId,
                op: 'event_$lte',
                ro: true,
                type: template.data.type.auto.eventdate,
                val: template.currentEndISO,
              });

              // add it to the first block
              for(let i = 0; i< currentFilters.length; i++){
                if(currentFilters[i].id == 'start'){
                  if(!currentFilters[i].sub) currentFilters[i].sub = [];
                  currentFilters[i].sub.push(template.endFiltId);
                  break;
                }
              }
            }
          }

          // save
          template.data.search.update("filter", currentFilters);
          // console.log("DATE SET filter updated", currentFilters);
        }
      };

      template.objectId = template.data.type._id+((template.data.parent)? '_'+template.data.parent._id : '');

      template.startFiltId = 'calFiltStart_' + template.objectId;
      template.endFiltId = 'calFiltEnd_' + template.objectId;
      template.dataContent = [];


      template.calId = ((overrideDefaults && overrideDefaults.prefix) || 'calendar_') + template.objectId;
      template.calendarElement = document.getElementById(template.calId);

      // --app-color-l30
      // --app-color-complement
      // --app-color-highlight

      const defaultColor = (overrideDefaults && 'defaultColor' in overrideDefaults)? overrideDefaults.defaultColor : (template.data.parent && template.data.parent.displc) || (template.data.app.color && getColor('--app-color-l2')) || getColor('--simitless-light');
      const fontColor = (overrideDefaults && 'fontColor' in overrideDefaults)? overrideDefaults.fontColor : (template.data.app.color && getColor('--app-color-contrast')) || getColor('--white');

      const searchDateStart = _.findWhere(template.data.search.filter, {op: 'event_$gte', type: template.data.type.auto.eventdate});
      const searchDateEnd = _.findWhere(template.data.search.filter, {op: 'event_$lte', type: template.data.type.auto.eventdate});

      // console.log("searchDates", searchDateStart, searchDateEnd, template.data.type.opts // if no search, and option has been set, set the most recent record as initial date
      //      && template.data.type.opts.recent
      //      && template.data.dataContent
      //      && template.data.dataContent.length > 0
      //      && template.data.type
      //      && template.data.type.auto
      //      && template.data.type.auto.eventdate
      //      && template.data.dataContent[0]
      //      && template.data.dataContent[0][template.data.type.auto.eventdate]);
      const initialDate =  // initialize to current search date
        (searchDateStart && searchDateEnd && searchDateStart.val && searchDateEnd.val && moment(searchDateStart.val).add(moment(searchDateEnd.val).diff(moment(searchDateStart.val))/2).toISOString())
        || (searchDateStart && searchDateStart.val || undefined)
        || (template.data.type.opts // if no search, and option has been set, set the most recent record as initial date
             && template.data.type.opts.recent
             && template.data.dataContent
             && template.data.dataContent.length > 0
             && template.data.type
             && template.data.type.auto
             && template.data.type.auto.eventdate
             && template.data.dataContent[0]
             && template.data.dataContent[0][template.data.type.auto.eventdate]
             && template.data.dataContent[0][template.data.type.auto.eventdate].start)
        || undefined;     // default to undefined for today


      // console.log("calendarElement", template.calId, template.calendarElement);
      template.calendar = new Calendar(template.calendarElement, {
        plugins: _.union([ dayGridPlugin, timeGridPlugin, interactionPlugin, bootstrapPlugin, momentPlugin, momentTimezonePlugin], (overrideDefaults && overrideDefaults.plugins && overrideDefaults.plugins.length > 0 && overrideDefaults.plugins) || []),
        initialView: (overrideDefaults && overrideDefaults.defaultView) || 'dayGridMonth',

        initialDate,
        // weekends: false -> options
        // firstDay: 1, // from locale
        // fixedWeekCount: false, // true default is 6 weeks always
        weekNumbers: true,
        weekNumberCalculation: 'ISO',
        eventTimeFormat: {hour: '2-digit', minute: '2-digit', meridiem: false},
        height: $(window).height()*0.75,
        contentHeight: $(window).height()*0.75, //'auto'
        navLinks: true,
        nowIndicator: true,
        headerToolbar: (overrideDefaults && overrideDefaults.header) || {
          start: 'title',
          center: 'prevYear,prev,today,next,nextYear',
          end: 'dayGridMonth,timeGridWeek,timeGridDay',
          // listMonth
          // basicWeek, basicDay, listYear, listWeek, listDay
        },
        themeSystem:  (overrideDefaults && overrideDefaults.themeSystem) || 'bootstrap',

        allDaySlot: true, //TODO what about calendars with all day events (no duration)?
        editable: true,
        selectable: true,
        dayMaxEventRows: true,
        dayMaxEvents: 10000, // keep it large not to be in the way but define it to be safer

        locales: localeModule && [localeModule] || [],
        locale: Locale.getLanguage(),
        timeZone: template.displayTimeZone.get(), // default

        eventSources: [
          {
            events: (fetchInfo, successCallback, failureCallback)=>{
              // console.log('refresh events', fetchInfo, template.dataContent);
              successCallback(template.dataContent);
            },

            backgroundColor: defaultColor,
            borderColor: (defaultColor && template.data.app.color && isLightColor(defaultColor))? fontColor : defaultColor,
            textColor: fontColor,
            color: fontColor,
            eventTimeFormat: { hour: '2-digit', minute: '2-digit', meridiem: false },
            progressiveEventRendering: true,
            allDay: false
          },
        ],
        datesSet: datesSetFunction,
        select: selectEvent,
        eventClick: clickEvent,
        eventDrop: modifyEvent,
        eventResize: modifyEvent,

        views: overrideDefaults && overrideDefaults.views || undefined
      });

      template.calendar.render();

      template.autorun(async ()=>{
        const lang = Locale.getLanguage();
        const langModule = await importCalendarLocale(lang);
        if(langModule){
          template.calendar.setOption('locales', [langModule]);
        }
        template.calendar.setOption('locale', interpretCalendarLocale(lang));
        template.calendar.render();
      });

      template.autorun(()=>{
        template.calendar.setOption('timeZone', template.displayTimeZone.get());
      });

      template.autorun(() =>{
        const context = [
          rwindow.screen(), rwindow.$docheight(),
          Template.currentData(),
          // template.bulkSelectMode && template.bulkSelectMode.get()
        ]; // rerun on data change and on hideFilters
        // remove tooltips when route_title_workflowIdEditSettings
        template.calendar.setOption('height', $(window).height()*0.75);
      });


      // build events for the calendar to be able to view
      template.autorun(()=>{
        const context = Template.currentData();
        template.dataContent = _.compact(context.dataContent.map((dataEvent)=>{ return dataToEvent(context.app, context.type, dataEvent, template.displayTimeZone.get())}));

        // well, refetching with a delay helps with the weird bug https://github.com/fullcalendar/fullcalendar/issues/5001 for now...
        // TODO main version has been updated. It may not be necessary anymore. But has not been tested yet (works as is... time to launch... etc.)
        Meteor.defer(()=>{
          template.calendar.getEventSources().forEach((eventSource)=>{eventSource.refetch()})
        });
      });
    }
  });
};

Template.calendar.onRendered(calendarOnRendered);

export function calendarOnDestroyed(){
  if(this && this.calendar)
    this.calendar.destroy();

  //TODO maybe don't clear all of the ro but just the ones it set itself?
  if(this && this.data && this.data.search){
    let currentFilters = this.data.search.filter;
    for(let i = 0; i< currentFilters.length; i++){
      if(currentFilters[i].ro){
        delete currentFilters[i].ro;
      }
    }
    this.data.search.update("filter", currentFilters);
  }
}
Template.calendar.onDestroyed(calendarOnDestroyed);



Template.createCalendarEvent.onCreated(function(){
  this.formValues = new ReactiveDict();
  this.formTypes = new ReactiveVar([]);
  this.formFilled = new ReactiveVar(false);
  // console.log("createCalendarEvent", this);

  // this.autorun(()=>{console.log("VALUE CHANGED", this.formValues.all());});

  this.autorun(()=>{
    const context = Template.currentData();
    if(context && context.presetValues){
      const keys = _.keys(context.presetValues);
      for (let i = 0; i < keys.length; i++) {
        this.formValues.set(keys[i], context.presetValues[keys[i]]);
      }
    }
  });

  this.autorun(()=>{
    const context = Template.currentData();
    const type = context.type;
    const formFields = [];
    Types.getSub(type).forEach((subType)=>{
      if(subType && subType.req
        || subType._id == type.auto.title
        || subType._id == type.auto.eventdate){
        formFields.push(subType);
      }
    });
    this.formTypes.set(formFields);
  });

  this.autorun(()=>{
    const context = Template.currentData();
    const type = context.type;
    const fieldTypes = this.formTypes.get();
    let filled = true;
    for (let i = 0; i < fieldTypes.length; i++) {
      const subType = fieldTypes[i];
      if((subType.req || subType._id == type.auto.eventdate) && !this.formValues.get(subType._id)){
        filled = false;
        break; // no need to conntinue checking other fields
      }
    }
    this.formFilled.set(filled);
  });

});

Template.createCalendarEvent.helpers({
  kickbackValue: (instance, fieldId)=>{
    return { update: (newValue) => { instance.formValues.set(fieldId, newValue); } }
  },
});

Template.createCalendarEvent.onRendered(function(){
  this.$('.event_dataValue').first().focus();
});

Template.createCalendarEvent.events({
  'click .event_closePopup': function(event, template){
    stopEvent(event, template, this);
    template.data.close();
  },
  'submit .event_createEvent': async function(event, template){
    stopEvent(event, template, this);
    if (template.formFilled.get){
       const button = template.$(".target_createEventButton");
       const prevButtonContent = deactivatebutton(button);

       // await import('/imports/data/input/client/methodsData.js');
       Meteor.callWithLock("insertNewData", template.data.parentId || null, template.data.type._id, template.formValues.all(), (error, result) => { //parentId,typeid,field, newvalue = null
         reactivatebutton(button, prevButtonContent);
         if(!processError(error, 468) && result){
           template.data.close();
           goToEditRecord({
             app: template.data.app,
             type: template.data.type,
             dataId: result,
             mode: 'edit',
             tab: template.data.type.tab ? template.data.type._id: null,
           });
         }
       });
    }
  },
});




Template.settings_calendar.events({
  'change .event_setHideTZ': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.hideTZ", !(template.data.type.opts && template.data.type.opts.hideTZ), processErrorLoc(495));
  },
  'change .event_setRecent': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.recent", !(template.data.type.opts && template.data.type.opts.recent), processErrorLoc(625));
  },
});
