import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { getCurrentPosition } from '/imports/tools/client/getCurrentPosition.js';
import { PositionTrackingCentrale } from '/imports/tools/client/trackingCentrale/';
import '/imports/style/glowingButton.css';
import '../latlng/latlng.js';
import '../latlng/latlng.css';
import '../latlng/selectLocationOnMap.js';
import './latlngmap.html';


Template.data_latlngmap.onCreated(async ()=>{
  this.initialUserPosition = new ReactiveVar();
  this.initialUserPosition.set(await getCurrentPosition());
});

Template.data_latlngmap.helpers({
  getMapData: function(app, type, value, parent, inline, editable, kickback, initialUserPosition){
    console.log("getMapData", value, kickback, initialUserPosition, Template.currentData());
    return{
      initialPosition: (value && value.coordinates && value.coordinates.length == 2 && value) || initialUserPosition,
      closedSearch: true,
      isInForm: true,
      viewOnly: type.ro || !editable,
      updateValue: kickback && kickback.update
    };
  }
});

Template.data_latlngmap.events({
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
