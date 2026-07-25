import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Types } from '/imports/database/collections/types.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Random } from 'meteor/random';
import { Tracker } from 'meteor/tracker';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import { getCurrentPosition, roundCoordinatesValue } from '/imports/tools/client/getCurrentPosition.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { loadMap, initMap, initHomeButton, defaultFlySettings } from '/imports/tools/maps/client/loadMap.js';
import '/imports/data/input/client/actions/bulkSelectControls.js';
import '/imports/tools/client/templateImport/';
import './map.html';
import './map.css';

//console.log("LOAD map.js");

Template.map.onCreated(function() {
  const template = this;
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
  }

  template.autorun(() => {
    const context = Template.currentData();
    if(context.search && context.search.limit && context.search.limit > 0){
      template.limit.set(context.search.limit);
    }

    if(template.map && template.map.flyToBounds && template.map.flyTo){ // only after initialization has been completed
      const searchPosition = _.findWhere(template.data.search.filter, {op: "$geoWithin"});
      if(searchPosition){
        const poly = L.polygon( // need to swap arrays, somewhow, polygon interprets lat lng swapped
          searchPosition && searchPosition.val && searchPosition.val.map((v)=>{ return [v[1],v[0]]})
        );
        if(poly && poly.getLatLngs()[0]){
          const polyBounds = poly.getBounds();
          const polyLatLng = polyBounds.getCenter();
          const mapBounds = template.map.getBounds();
          const closeEnough = Math.floor(polyBounds.getNorthEast().lat) == Math.floor(mapBounds.getNorthEast().lat) && Math.floor(polyBounds.getNorthEast().lng) == Math.floor(mapBounds.getNorthEast().lng)
          && Math.floor(polyBounds.getSouthWest().lat) == Math.floor(mapBounds.getSouthWest().lat) && Math.floor(polyBounds.getSouthWest().lng) == Math.floor(mapBounds.getSouthWest().lng)

          if(!closeEnough){
            // console.log("SET SEARCH BOUNDS IN MAP", polyBounds, closeEnough);
            template.map.flyToBounds(polyBounds, defaultFlySettings);
            L.setCurrentPosition(template, template.map, polyLatLng, null, Locale.field(template.data.type, 'name', template.data.app));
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

  template.autorun(() =>{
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
});

Template.map.helpers({
});

Template.map.events({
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
});

Template.map.onRendered(async function(){
  const template = this;
  const L = await loadMap();
  // console.log("MAP RENDER", this);
  const positionTypeId = template.data.type && template.data.type.auto && template.data.type.auto.position;
  const searchFilter = _.findWhere(template.data.search.filter, {op: "$geoWithin"});

  let hasInitVal = false;
  let initLatLng = null;
  let polyBounds = null;

  const poly = L.polygon( // need to swap arrays, somewhow, polygon interprets lat lng swapped
    searchFilter && searchFilter.val && searchFilter.val.map((v)=>{ return [v[1],v[0]]}) ||
    (!this.data.type.loadpos && (positionTypeId && template.data.dataContent && template.data.dataContent.length > 0 && _.compact(template.data.dataContent.map((v)=>{return v && v[positionTypeId] && v[positionTypeId].coordinates && [v[positionTypeId].coordinates[1], v[positionTypeId].coordinates[0]]}))))
  );
  if(poly && poly.getLatLngs() && poly.getLatLngs()[0] && poly.getLatLngs()[0][0]){
    polyBounds = poly.getBounds();
    if(polyBounds){
      initLatLng = polyBounds.getCenter();
      hasInitVal = true;
    }
  }

  template.objectId = template.data.type._id+((template.data.parent)? '_'+template.data.parent._id : '');
  template.filtId = 'mapFilt_' + template.objectId;

  template.autorun(function (computation) {
    const context = Template.currentData();
    if(!context.inline && context.type.sub){
      computation.stop(); // currently initializing, stop trying again later
      Tracker.nonreactive(()=>{
        Meteor.setTimeout(async () => {
          template.map = L.map(template.find('#map_'+template.data.type._id+((template.data.parent && template.data.parent._id)? '_'+template.data.parent._id : '')), {
            zoomControl: false,
            minZoom: 3,
          })

          if(hasInitVal && polyBounds){
            template.map.fitBounds(polyBounds,{paddingTopLeft: [50, 75], paddingBottomRight: [150, 150], maxZoom: 12})
          }else{
            const coords = (await getCurrentPosition()).coordinates;
            initLatLng = [coords[1],coords[0]]; // in autorun so that it gets the last coordinates if when refreshing (coordinates are not reactive, other trigger) it updates the location
            template.map.setView(initLatLng, 12);
          }

          initHomeButton(template.map);

          template.control = L.Control.openCageSearch({
            key: Meteor.settings.public.mapping.geocoding,
            limit: 15, // number of results to be displayed
            position: 'topright',
            placeholder: '... 1 Rue du Champ de Mars, Paris, France ...	↵ ', // the text in the empty search box
            errorMessage: Locale.translate('no_results'),
            showResultIcons: true,
            collapsed: true,
            expand: 'click',
            language: Locale.getLanguage(),
          }).addTo(template.map);


          const creationRights = SystemRoles.hasRight('create','data', context.type._id, Meteor.user(), 439);

          template.control.markGeocode = (result)=>{
            if (result.bounds) {
              template.map.flyToBounds(result.bounds, defaultFlySettings);
            } else {
              template.map.flyTo(result.center, defaultFlySettings);
            }
            L.setCurrentPosition(template, template.map, result.center, creationRights && result.name, creationRights && Locale.field(template.data.type, 'name', template.data.app));
          }

          // console.log("MAP", template.map);

          // const latLng = poly.getLatLngs()[0][0]; //L.latLng(0, 0);
          // L.LatLngFromGeoJSON(
          //   // searchFilter && searchFilter.val && {type: "Polygon", coordinates: [searchFilter.val]} ||
          //   // (!this.data.type.loadpos && lastDataItem && lastDataItem[positionTypeId] && lastDataItem[positionTypeId]) ||
          //   await getCurrentPosition()
          // );
          // const result = creationRights && await template.control.options.geocoder.getBestAddress(latLng.lat+', '+latLng.lng);
          // result && result.formatted ||
          L.setCurrentPosition(template, template.map, initLatLng, null, creationRights && Locale.field(template.data.type, 'name', template.data.app));



          template.map.on('click', async function(event){
            const result = creationRights && await template.control.options.geocoder.getBestAddress(event.latlng.lat+', '+event.latlng.lng);
            L.setCurrentPosition(template, template.map, event.latlng, creationRights && result.formatted, creationRights && Locale.field(template.data.type, 'name', template.data.app));
          });

          let markers = [];

          template.autorun(()=>{
            const context = Template.currentData();
            if(context.type.auto && context.type.auto.position){
              markers.forEach((marker)=>{
                template.map.removeLayer(marker);
              });
              marker = [];

              if(SystemRoles.hasRight('view','data', context.type._id, Meteor.user(), 442)){
                context.dataContent.forEach((data)=>{
                  const viewRight = SystemRoles.hasRight('view','data', data, Meteor.user(), 440);

                  if(viewRight){
                    const editRight = SystemRoles.hasRight('edit','data', data, Meteor.user(), 441);

                    const coords = data[context.type.auto.position];
                    if(coords && coords.coordinates && coords.coordinates[1] && coords.coordinates[0]){
                      const latLng = L.LatLngFromGeoJSON(coords);

                      // console.log("dataItem", data);
                      const colorClass = data.displc && `dataItem-maker-color-${context.type._id}-${data._id}` || 'text-primary' ;
                      let textBubble = data.displ
                      + '<br><br>'
                      + Locale.translate('data_field_position', latLng)
                      + ((coords.properties && coords.properties.address)? '<br>'+coords.properties.address : '')
                      + '<br><br>'
                      + `<a href="${Router.currentLocale()}/a/${context.app.urlid}/type/${context.type._id}/data/${data._id}" class="text-success event_openMarkerRecordDetailsPopup" data-record-id="${data._id}"><i class="fas fa-eye fa-lg"></i> View</a> `;

                      if(editRight && !context.type.popMode == 'view') textBubble += `<a href="${Router.currentLocale()}/a/${context.app.urlid}/type/${context.type._id}/data/${data._id}" class="mr-2 ml-2 text-info event_openMarkerRecordEditDetailsPopup" data-record-id="${data._id}"><i class="far fa-pencil-alt fa-lg"></i> Edit</a>`;

                      const marker = new L.Marker(latLng, {
                        icon: L.divIcon({className: 'fal fa-map-pin fa-2x '+colorClass}),
                        draggable: true,
                        autoPan: true,
                        keyboard: true,
                        riseOnHover: true,
                      }).bindPopup(textBubble)
                      .addTo(template.map);

                      if(editRight){ //check if(can edit), just for convenience, this is done on the server side anyway
                        marker.on('dragend', async (...args) => {
                          const latLng = marker.getLatLng();
                          // console.log("RECORD dragged around", args);

                          const newValue = {
                            type: "Point",
                            coordinates: [
                              Math.round(latLng.lng*1000000)/1000000,
                              Math.round(latLng.lat*1000000)/1000000
                            ],
                          }
                          const address = await template.control.options.geocoder.getBestAddress(latLng.lat+', '+latLng.lng);
                          if(address && address.formatted){
                            if(!newValue.properties) newValue.properties = {};
                            newValue.properties.address = address.formatted;
                            newValue.properties.what3words = address.annotations.what3words;
                            newValue.properties.MGRS = address.annotations.MGRS;
                          }

                          //TODO update data record
                          if(await FilterTools.validateUniqueness(context.type, data._id, newValue) && FilterTools.validateConstraints(context.type, newValue) && FilterTools.validateValueConstraints(data, context.type, newValue)){ // check and update if validated
                            if(data._id) { //check that the object does exists
                              if(!_.isEqual(data[context.type.auto.position], newValue)) {
                                const ensureDataTypeCreationOnClient = DataManager.getCollection(data.typeId); // https://github.com/meteor/meteor/issues/3025
                                Meteor.callWithLock("updateData", "MCUD9", data.typeId, data._id, context.type.auto.position, newValue, (error, result)=>{
                                  // console.log("updateData done", error, result);
                                  if(processError(error, 467)){
                                    //revert position on failure
                                    marker.setLatLng(latLng);
                                  }
                                  template.popupOnNextReload = data._id;
                                });
                                return; // prevent revertFunc here as all went well so far, the rest is processed in the callback
                              }
                            }
                          }
                        });
                      }

                      markers.push(marker);

                      // open popup
                      if(data._id == template.popupOnNextReload){
                        Meteor.setTimeout(()=>{
                          marker.openPopup();
                          template.popupOnNextReload = null;
                        }, 500);
                      }
                    }
                  }
                });
              }
            }
          });

          //create filter events
          template.updateFilters = _.debounce(() => {
            const bounds = template.map.getBounds();
            const box = _.map([
              bounds.getNorthEast(),bounds.getNorthWest(),bounds.getSouthWest(),bounds.getSouthEast(),bounds.getNorthEast()
            ],(latLng)=>{return [roundCoordinatesValue(latLng.lng), roundCoordinatesValue(latLng.lat)];});

            // check if any thing is missing
            if(!(template.data.type.auto && template.data.type.auto && template.data.type.auto.position)){
              console.warn("MISSING INFO in map updateFilters", template.data);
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

              // $and base container established at this point
              let foundFilt = false;
              // try to find the start and end bounds coordinates to modify them to match current calendar views
              for(let i = 0; i< currentFilters.length; i++){
                if(currentFilters[i].id == template.filtId){
                  currentFilters[i].op = '$geoWithin'; // reset that as well, just in case
                  currentFilters[i].ro = true; // ensure read only again
                  currentFilters[i].type = template.data.type.auto.position;
                  currentFilters[i].val = box;
                  // currentFilters[i].large = (template.map.getZoom() <= 4);
                  foundFilt = true;
                  break;
                }
              }

              if(!foundFilt){
                // create search node
                currentFilters.push({
                  id: template.filtId,
                  op: '$geoWithin',
                  ro: true,
                  type: template.data.type.auto.position,
                  val: box,
                  // large: (template.map.getZoom() <= 4)
                });

                // add it to the first block
                for(let i = 0; i< currentFilters.length; i++){
                  if(currentFilters[i].id == 'start'){
                    if(!currentFilters[i].sub) currentFilters[i].sub = [];
                    currentFilters[i].sub.push(template.filtId);
                    break;
                  }
                }
              }

              // save
              template.data.search.update("filter", currentFilters);
            }
          }, 500);

          template.removeFilters = () => {
            //TODO maybe don't clear all of the ro but just the ones it set itself?
            let currentFilters = template.data.search.filter;
            for(let i = 0; i< currentFilters.length; i++){
              if(currentFilters[i].ro){
                delete currentFilters[i].ro;
              }
            }
            template.data.search.update("filter", currentFilters);
          }

          template.map.on('load', ()=>{ template.updateFilters(); });
          template.map.on('moveend', ()=>{ template.updateFilters(); });
          template.map.on('zoomend', ()=>{ template.updateFilters(); });
          template.map.on('resize', ()=>{ template.updateFilters(); });

          template.map.on('unload', ()=>{ template.removeFilters(); });

          initMap(template.map);

          template.updateFilters(template.map.getBounds());
        }, 1000);
      });
    }
  });
});

Template.map.onDestroyed(function(){
  this.removeFilters && this.removeFilters();
});

Template.map.events({
  'click .event_createNewRecord': async function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_createNewRecord");
    const prevButtonContent = deactivatebutton(button);

    //create record
    if(template.data.type.auto && template.data.type.auto.position && template.currentPositionMarker){
      const latLng = template.currentPositionMarker.getLatLng();
      const newValue = {
        type: "Point",
        coordinates: [
          Math.round(latLng.lng*1000000)/1000000,
          Math.round(latLng.lat*1000000)/1000000
        ],
      }
      const address = await template.control.options.geocoder.getBestAddress(latLng.lat+', '+latLng.lng);
      if(address && address.formatted){
        if(!newValue.properties) newValue.properties = {};
        newValue.properties.address = address.formatted;
        newValue.properties.what3words = address.annotations.what3words;
        newValue.properties.MGRS = address.annotations.MGRS;
      }
      const newEvent = {[template.data.type.auto.position]: newValue};

      // await import('/imports/data/input/client/methodsData.js');

      Meteor.callWithLock("insertNewData", template.data.parent && template.data.parent._id || null, template.data.type._id, newEvent, (error, result) => { //parentId,typeid,field, newvalue = null
        if(!processError(error, 468) && result){
          goToEditRecord({
            app: template.data.app,
            type: template.data.type,
            dataId: result,
            mode: 'edit',
            tab: template.data.type.tab ? template.data.type._id: null,
          });
        }
        reactivatebutton(button, prevButtonContent);
      });
    }
  },
  'click .event_openMarkerRecordDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: template.data.type,
      dataId: event.target.dataset.recordId,
      mode:  'view',
      tab: template.data.type.tab? template.data.type._id: null
    });
  },
  'click .event_openMarkerRecordEditDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    goToEditRecord({
      app: template.data.app,
      type: template.data.type,
      dataId: event.target.dataset.recordId,
      mode:  'edit',
      tab: template.data.type.tab? template.data.type._id: null
    });
  }
});
