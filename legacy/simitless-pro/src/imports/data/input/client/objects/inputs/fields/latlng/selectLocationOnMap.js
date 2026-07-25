import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Random } from 'meteor/random';
import { loadMap, initMap, initHomeButton } from '/imports/tools/maps/client/loadMap.js';
import { getCurrentPosition } from '/imports/tools/client/getCurrentPosition.js';
import './selectMap.css';
import './selectLocationOnMap.html';


Template.selectLocationOnMap.onCreated(function(){
  this.mapElementId = 'map_'+Random.id();
  this.selectedValue = new ReactiveVar(this.data.initialPosition);

  this.autorun(()=>{
    const context = Template.currentData();
    this.selectedValue.set(context.initialPosition)
  });
});

Template.selectLocationOnMap.onRendered(async function(){
  const L = await loadMap();
  const coords = this.selectedValue.get();
  const viewLatLng = L.LatLngFromGeoJSON(coords || await getCurrentPosition());

  Meteor.setTimeout(async () => {
    this.map = L.map(this.find('#'+this.mapElementId), {
      zoomControl: false
    }).setView(viewLatLng, 17);

    initHomeButton(this.map);

    if(!this.data.viewOnly){
      this.control = L.Control.openCageSearch({
        key: Meteor.settings.public.mapping.geocoding,
        limit: 15, // number of results to be displayed
        position: 'topright',
        placeholder: '... 1 Rue du Champ de Mars, Paris, France ...	↵ ', // the text in the empty search box
        errorMessage: Locale.translate('no_results'),
        showResultIcons: true,
        collapsed: !!this.data.closedSearch,
        expand: 'click',
        language: Locale.getLanguage(),
      }).addTo(this.map);

      this.control.markGeocode = (result)=>{
        var bounds = result.bounds;
        // console.log("result", result);
        if (result.bounds) {
          this.map.fitBounds(result.bounds);
        } else {
          this.map.flyTo(result.center);
        }

        this.selectedValue.set({
          type: "Point",
          coordinates: [
            Math.round(result.center.lng*1000000)/1000000,
            Math.round(result.center.lat*1000000)/1000000
          ],
          properties: {
            address: result.name
          }
        });
      };
    }

    initMap(this.map);

    //mechanism to create marker/value
    this.map.on('click', async (e)=>{
      // console.log("map event click", e, this);
      if(!this.marker){
        this.marker = L.marker(e.latlng, {
          icon: L.divIcon({className: 'fal fa-map-pin fa-2x text-primary'}),
          draggable: !this.data.viewOnly,
          autoPan: true,
          keyboard: true,
          riseOnHover: true,
        }).addTo(this.map);

        const newLatLng = this.marker.getLatLng();
        const newValue = {
          type: "Point",
          coordinates: [
            Math.round(newLatLng.lng*1000000)/1000000,
            Math.round(newLatLng.lat*1000000)/1000000
          ],
        }
        const address = await this.control.options.geocoder.getBestAddress(newLatLng.lat+', '+newLatLng.lng);
        if(address && address.formatted){
          if(!newValue.properties) newValue.properties = {};
          newValue.properties.address = address.formatted;
          newValue.properties.what3words = address.annotations.what3words;
          newValue.properties.MGRS = address.annotations.MGRS;
        }
        this.marker.bindPopup(Locale.translate('data_field_position', newLatLng) + ((newValue.properties && newValue.properties.address)? '<br>'+newValue.properties.address : '')).openPopup();
        this.selectedValue.set(newValue);
        this.$('#addressSearch').val('');
      }
    });

    // process data and marker
    this.autorun(async ()=>{
      const coords = this.selectedValue.get();
      const changedLatLng = L.LatLngFromGeoJSON(coords);

      if(coords && changedLatLng){
        if(!this.marker){
          this.marker = L.marker(changedLatLng, {
            icon: L.divIcon({className: 'fal fa-map-pin fa-2x text-primary'}),
            draggable: !this.data.viewOnly,
            autoPan: true,
            keyboard: true,
            riseOnHover: true,
          }).addTo(this.map);

          this.marker.bindPopup(Locale.translate('data_field_position', changedLatLng) + ((coords.properties && coords.properties.address)? '<br>'+coords.properties.address : '')).openPopup();

          if(!this.data.viewOnly){
            // can edit, add actions
            this.marker.on('dragend', async (...args) => {
              //console.log("dragend", this.marker, args);
              const newLatLng = this.marker.getLatLng();
              const newValue = {
                type: "Point",
                coordinates: [
                  Math.round(newLatLng.lng*1000000)/1000000,
                  Math.round(newLatLng.lat*1000000)/1000000
                ],
              }
              const address = await this.control.options.geocoder.getBestAddress(newLatLng.lat+', '+newLatLng.lng);
              if(address && address.formatted){
                if(!newValue.properties) newValue.properties = {};
                newValue.properties.address = address.formatted;
                newValue.properties.what3words = address.annotations.what3words;
                newValue.properties.MGRS = address.annotations.MGRS;
              }
              this.selectedValue.set(newValue);
              this.$('#addressSearch').val('');
            });
          }
        }


        this.marker.setLatLng(changedLatLng);
        this.marker.setPopupContent(Locale.translate('data_field_position', changedLatLng) + ((coords.properties && coords.properties.address)? '<br>'+coords.properties.address : '')).openPopup();
        this.map.flyTo(changedLatLng);
      }else{
        if(this.marker){
          this.map.removeLayer(this.marker); //delete marker, no coordinates left
          this.marker = null;
        }
      }

      if(this.data.isInForm && this.data.updateValue){
        await this.data.updateValue(coords);
      }
      // console.log("map marker changed", {map :this.map, marker: this.marker});
    });
  }, 500);
});

Template.selectLocationOnMap.onDestroyed(function(){
  this.map && this.map.remove();
});

Template.selectLocationOnMap.events({
  'click .event_closePopup': function(event, template){
    stopEvent(event, template, this);
    template.data.close();
  },
  'click .event_saveValue': async function(event, template){
    stopEvent(event, template, this);
    await template.data.updateValue(template.selectedValue.get());
    template.data.close();
  },
  'click .leaflet-control-ocd-search-alternatives li a': function(event, template){
    stopEvent(event, template, this); // prevent adding # to url by leaflet
  }
});
