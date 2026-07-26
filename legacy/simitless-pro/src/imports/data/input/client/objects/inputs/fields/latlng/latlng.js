import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { getCurrentPosition } from '/imports/tools/client/getCurrentPosition.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { PositionTrackingCentrale } from '/imports/tools/client/trackingCentrale/';
import '/imports/style/glowingButton.css';
import './latlng.css';
import './latlng.html';


Template.data_latlng.events({
  "input .event_dataLatValue, input .event_dataLngValue": function(event, template) {
    stopEvent(event, template, this);
    if(parseInt(event.target.value*1000000) != event.target.value*1000000)
    event.target.value = Math.round(event.target.value*1000000)/1000000;
  },
  'focus/blur/change/input .event_dataLatValue, focus/blur/change/input .event_dataLngValue': throttleInput(async function updateLatDataFieldEvent(event, template) {
    stopEvent(event, template, this);
    const newValue = {
      type: 'Point',
      coordinates: [
        Math.round(parseFloat(template.$('.event_dataLngValue').val())*1000000)/1000000,
        Math.round( parseFloat(template.$('.event_dataLatValue').val())*1000000)/1000000
      ],
    }
    //TODO no loaded map available here to get geocoder
    // const address = await template.control.options.geocoder.getBestAddress(latLng.lat+', '+latLng.lng);
    // if(address && address.formatted){
    //   if(!newValue.properties) newValue.properties = {};
    //   newValue.properties.address = address.formatted;
    //   newValue.properties.what3words = address.annotations.what3words;
    //   newValue.properties.MGRS = address.annotations.MGRS;
    // }
    await template.data.kickback.update(newValue);
  }, {focus: lockField, blur: unlockField, jqueryvalueField: '.event_dataLatValue, .event_dataLngValue'}),
  'click .event_useCurrent': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_useCurrent");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    await template.data.kickback.update(await getCurrentPosition());
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_findFromAddress': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_findFromAddress");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    const pos = template.data.value && template.data.value.coordinates && template.data.value.coordinates.length == 2 && template.data.value || await getCurrentPosition();
    //TODO lock field edition when popup is open?
    await import('./selectLocationOnMap.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.selectLocationOnMap, {data: {
      initialPosition: pos,
      updateValue: template.data.kickback.update
    }}); //width: "small"
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_showMap': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_showMap");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    const pos = template.data.value && template.data.value.coordinates && template.data.value.coordinates.length == 2 && template.data.value || await getCurrentPosition();
    await import('./selectLocationOnMap.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.selectLocationOnMap, {data: {
      initialPosition: pos,
      closedSearch: true,
      updateValue: template.data.kickback.update
    }}); //width: "small"
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_showOnMap': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_showOnMap");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    const pos = template.data.value && template.data.value.coordinates && template.data.value.coordinates.length == 2 && template.data.value || null; // || await getCurrentPosition();
    if(pos){
      await import('./selectLocationOnMap.js');
      const { Popups } = await import('/imports/tools/client/popups/');
      await Popups.template(Template.selectLocationOnMap, {data: {
        initialPosition: pos,
        closedSearch: true,
        viewOnly: true,
        // updateValue: template.data.kickback.update
      }}); //width: "small"
    }else{
      import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
        toastr.warning(Locale.translate('data_no_value_expl'), Locale.translate('data_no_value'));
      });
    }
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_googleDirections': async function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show');
    const pos = template.data.value && template.data.value.coordinates && template.data.value.coordinates.length == 2 && template.data.value || null; // || await getCurrentPosition();
    if(pos){
      const currentPosition = await getCurrentPosition()
      if(currentPosition){
        const popup = window.open(`https://www.google.fr/maps/dir/${currentPosition.coordinates[1]}%2C${currentPosition.coordinates[0]}/${pos.coordinates[1]}%2C${pos.coordinates[0]}/`, '_blank');
      }else{
        import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
          toastr.warning(Locale.translate('data_fields_latlng_no_pos'));
        });
      }
    }else{
      import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
        toastr.warning(Locale.translate('data_no_value_expl'), Locale.translate('data_no_value'));
      });
    }
  },
  'click .event_OSMDirections': async function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show');
    const pos = template.data.value && template.data.value.coordinates && template.data.value.coordinates.length == 2 && template.data.value || null; // || await getCurrentPosition();
    if(pos){
      const currentPosition = await getCurrentPosition()
      if(currentPosition){
        console.log("positions", {currentPosition, pos});
        const popup = window.open(`https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${currentPosition.coordinates[1]}%2C${currentPosition.coordinates[0]}%3B${pos.coordinates[1]}%2C${pos.coordinates[0]}`,'_blank');
      }else{
        import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
          toastr.warning(Locale.translate('data_fields_latlng_no_pos'));
        });
      }
    }else{
      import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
        toastr.warning(Locale.translate('data_no_value_expl'), Locale.translate('data_no_value'));
      });
    }
  },
  // 'click .event_viamichelinDirections': async function(event, template){
  //   stopEvent(event, template, this);
  //   template.$('.show').removeClass('show');
  //   const pos = template.data.value && template.data.value.coordinates && template.data.value.coordinates.length == 2 && template.data.value || null; // || await getCurrentPosition();
  //   if(pos){
  //     const currentPosition = await getCurrentPosition()
  //     if(currentPosition){
  //       const popup = window.open(`https://www.viamichelin.fr/web/Itineraires?departure=${currentPosition.coordinates[1]}%2C${currentPosition.coordinates[0]}&arrival=${pos.coordinates[1]}%2C${pos.coordinates[0]}`, '_blank');
  //     }else{
  //       import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
  //         toastr.warning(Locale.translate('data_fields_latlng_no_pos'));
  //       });
  //     }
  //   }else{
  //     import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
  //       toastr.warning(Locale.translate('data_no_value_expl'), Locale.translate('data_no_value'));
  //     });
  //   }
  // },
  'click .event_clearValue': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_clearValue");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    await template.data.kickback.update(null);
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_toggleTracking': function(event, template) {
    stopEvent(event, template, this);
    const currentTracking = PositionTrackingCentrale.currentTracking.get()
    if(currentTracking && currentTracking.parentId == template.data.parent._id){
      PositionTrackingCentrale.stopTracker();
    }else{
      if(template.data.type.opts && template.data.type.opts.trackable){
        PositionTrackingCentrale.registerTracker(template.data.app._id, template.data.parent.typeId, template.data.parent._id, template.data.type._id, template.data.type.opts.trackable);
      }
    }
  },
});

Template.edit_latlng.events({
  'input .event_typeDefaultLatValue, input .event_typeDefaultLngValue': function(event, template) {
    stopEvent(event, template, this);
    if(parseInt(event.target.value*1000000) != event.target.value*1000000)
    event.target.value = Math.round(event.target.value*1000000)/1000000;
  },
  'focus/blur/change/input .event_typeDefaultLatValue, focus/blur/change/input .event_typeDefaultLngValue': throttleInput(async function updateLngDefaultValueEvent(event, template) {
    stopEvent(event, template, this);
    const newValue = {
      type: 'Point',
      coordinates: [
        Math.round(parseFloat(template.$('.event_typeDefaultLngValue').val())*1000000)/1000000,
        Math.round(parseFloat(template.$('.event_typeDefaultLatValue').val())*1000000)/1000000
      ],
    }
    // const address = await this.control.options.geocoder.getBestAddress(latLng.lat+', '+latLng.lng);
    // if(address && address.formatted){
    //   if(!newValue.properties) newValue.properties = {};
    //   newValue.properties.address = address.formatted;
    //   newValue.properties.what3words = address.annotations.what3words;
    //   newValue.properties.MGRS = address.annotations.MGRS;
    // }

    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", newValue, processErrorLoc(171));
  }, {focus: lockField, blur: unlockField, jqueryvalueField: '.event_typeDefaultLatValue, .event_typeDefaultLngValue'}),
  'click .event_useCurrent': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_useCurrent");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", await getCurrentPosition(), processErrorLoc(465));
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_findFromAddress': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_findFromAddress");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    const pos = template.data.type && template.data.type.defVal && template.data.type.defVal.coordinates && template.data.value.coordinates.length == 2 && template.data.value || await getCurrentPosition();
    //TODO lock field edition when popup is open?
    await import('./selectLocationOnMap.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.selectLocationOnMap, {data: {
      initialPosition: pos,
      updateValue: (newValue)=>{
        Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", newValue, processErrorLoc(469));
      }
    }});
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_showMap': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_showMap");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    const pos = template.data.type && template.data.type.defVal && template.data.type.defVal.coordinates && template.data.value.coordinates.length == 2 && template.data.value || await getCurrentPosition();
    //TODO lock field edition when popup is open?
    await import('./selectLocationOnMap.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.selectLocationOnMap, {data: {
      initialPosition: pos,
      closedSearch: true,
      updateValue: (newValue)=>{
        Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", newValue, processErrorLoc(470));
      }
    }});
    // Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", await getCurrentPosition(), processErrorLoc(465));
    reactivatebutton(button, prevButtonContent);
  },
  'click .event_clearValue': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_clearValue");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "defVal", null, processErrorLoc(469));
    reactivatebutton(button, prevButtonContent);
  },
});

function updateSearchField(value, template) {
  const filters = template.data.search.filter;

  for(let i = 0; i < filters.length; i++){
    if(filters[i].id == template.data.filterStep){
      filters[i].val = value;
      template.data.search.update("filter", filters);
      return;
    }
  }
}

Template.search_latlng.events({
  'click .event_selectShape': async function(event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_selectShape");
    const prevButtonContent = deactivatebutton(button);
    template.$('.show').removeClass('show');

    await import('./selectAreaOnMap.js');
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.selectAreaOnMap, {data: {
      initialValue: template.data.filterVal && {
        type: 'Polygon',
        coordinates: [template.data.filterVal]
      } || await getCurrentPosition(),
      updateValue: (value)=>{
        updateSearchField(value, template);
      }
    }}); //width: "small"
    reactivatebutton(button, prevButtonContent);
  },
  // 'click .event_useCurrent': async function(event, template) {
  //   stopEvent(event, template, this);
  //   const button = template.$(".event_useCurrent");
  //   const prevButtonContent = deactivatebutton(button);
  //   template.$('.show').removeClass('show');
  //   updateSearchField(await getCurrentPosition(), template);
  //   reactivatebutton(button, prevButtonContent);
  // },
  // 'click .event_findFromAddress': async function(event, template) {
  //   stopEvent(event, template, this);
  //   const button = template.$(".event_findFromAddress");
  //   const prevButtonContent = deactivatebutton(button);
  //   template.$('.show').removeClass('show');
  //   // updateSearchField(await getCurrentPosition(), template);
  //   reactivatebutton(button, prevButtonContent);
  // },
  // 'click .event_showMap': async function(event, template) {
  //   stopEvent(event, template, this);
  //   const button = template.$(".event_showMap");
  //   const prevButtonContent = deactivatebutton(button);
  //   template.$('.show').removeClass('show');
  //   // updateSearchField(await getCurrentPosition(), template);
  //   reactivatebutton(button, prevButtonContent);
  // },
  // 'click .event_clearValue': async function(event, template) {
  //   stopEvent(event, template, this);
  //   const button = template.$(".event_clearValue");
  //   const prevButtonContent = deactivatebutton(button);
  //   template.$('.show').removeClass('show');
  //   updateSearchField(null, template);
  //   reactivatebutton(button, prevButtonContent);
  // },
});

Template.settings_latlng.events({
  'change .event_setInlineAct': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.inlineAct", !(template.data.type.opts && template.data.type.opts.inlineAct), processErrorLoc(539));
  },
  'change .event_setTrackable': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.trackable", !(template.data.type.opts && template.data.type.opts.trackable) && 10 || null, processErrorLoc(540));
  },
  'input .event_setTrackableTime': _.debounce(function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.trackable", event.target.value || null, processErrorLoc(541));
  }, 1000),
});
