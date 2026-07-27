import { Meteor } from 'meteor/meteor';
import { getCurrentPosition } from '/imports/tools/client/getCurrentPosition.js';

// import { loadMap, initMap } from '/imports/tools/maps/client/loadMap.js';


export async function loadMap(){
  if(!global.L){
    // get main library
    global.L = await import('leaflet');

    // set location of icons on our own asset store
    global.L.Icon.Default.imagePath = `//${Meteor.settings.public.servers.assets}/img/geo/`;

    // add custom marker info
    await Promise.all([
      import('./leaflet.css'),
      import('./leaflet-custom.css'),
      import('./opencage/opencageLeafletSearch.css'),
      import('./opencage/opencageLeafletSearch.js'),
    ]);

    // add standard function to convert GeoJSON to leaflet LatLng, including finding controid in case the json is a Polygon
    global.L.LatLngFromGeoJSON = function(json){
      if(json){
        if(json.type == "Point"){
          if(json && json.coordinates && _.isArray(json.coordinates) && json.coordinates.length == 2){
            if(json.coordinates[1] && json.coordinates[0]){
              return new L.LatLng(json.coordinates[1], json.coordinates[0]);
            }else return null;
          }
        }else if(json.type == "Polygon"){
          if(json && json.coordinates && json.coordinates[0] && json.coordinates[0].length > 0){
            // based on https://stackoverflow.com/questions/22796520/finding-the-center-of-leaflet-polygon
            const arr = json.coordinates[0];
            let twoTimesSignedArea = 0;
            let cxTimes6SignedArea = 0;
            let cyTimes6SignedArea = 0;

            const length = arr.length;

            function x(i) { return arr[i % length][0] };
            function y(i) { return arr[i % length][1] };

            for(let i = 0; i < arr.length; i++) {
              const twoSA = x(i)*y(i+1) - x(i+1)*y(i);
              twoTimesSignedArea += twoSA;
              cxTimes6SignedArea += (x(i) + x(i+1)) * twoSA;
              cyTimes6SignedArea += (y(i) + y(i+1)) * twoSA;
            }
            const sixSignedArea = 3 * twoTimesSignedArea;
            return new L.LatLng(cyTimes6SignedArea / sixSignedArea, cxTimes6SignedArea / sixSignedArea);
          }
        }
      }
      return null;
    }


    // add standard function to add a "current position" marker.
    global.L.setCurrentPosition = function(template, map, latLng, address, newTypeName){
      if (template.currentPositionMarker) {
        map.removeLayer(template.currentPositionMarker);
      }

      if(latLng){
        const content = ((address)? address : '') + ((address && newTypeName)?'<br><br>':'') + ((newTypeName)?'<a href="#" class="event_createNewRecord"><i class="fas fa-plus"></i> '+newTypeName+'</a>':'');

        if(!_.isEmpty(content.trim())){
          template.currentPositionMarker = new L.Marker(latLng, {
            icon: L.divIcon({className: 'fas fa-plus fa-2x text-primary-light'}),
            draggable: !!newTypeName,
            autoPan: !!newTypeName,
            keyboard: true,
            riseOnHover: true,
          }).bindPopup(content)
          .addTo(map)

          if(address){
            template.currentPositionMarker.openPopup();
          }

          if(!!newTypeName){
            template.currentPositionMarker.on('dragend', async (...args) => {
              const latLng = template.currentPositionMarker.getLatLng();
              const result = await template.control.options.geocoder.getBestAddress(latLng.lat+', '+latLng.lng);
              if(result && result.formatted){
                template.currentPositionMarker.setPopupContent(
                  ((result.formatted)? result.formatted : '')
                  + ((result.formatted && newTypeName)?'<br><br>':'')
                  + ((newTypeName)?'<a href="#" class="event_createNewRecord"><i class="fas fa-plus"></i> '+newTypeName+'</a>':'')
                ).openPopup();
              }
            });
          }
        }
      }
    }

  }
  // ready!
  return global.L;
}


export function initMap(map){
  global.L.tileLayer(
    Meteor.settings.public.mapping.tiles,
    {
      attribution: "Maps © <a href=\"https://www.thunderforest.com/\">Thunderforest</a>, Data © <a href=\"https://www.openstreetmap.org/copyright\">OpenStreetMap contributors</a>, Geocoding by <a href=\"https://opencagedata.com/\">OpenCage Geocoder</a>"
    }
  ).addTo(map);
}


export const defaultFlySettings = {pan: {animate: true, duration: 1.5, easeLinearity: 0.25}};


export function initHomeButton(map){
  // custom zoom bar control that includes a Zoom Home function
  global.L.Control.zoomHome = global.L.Control.extend({
      options: {
          position: 'topleft',
          zoomInText: '<i class="fas fa-plus fa-lg"></i>',
          zoomInTitle: 'Zoom in',
          zoomOutText: '<i class="fas fa-minus fa-lg"></i>',
          zoomOutTitle: 'Zoom out',
          zoomHomeText: '<i class="fas fa-home fa-lg"></i>',
          zoomHomeTitle: 'Current Position'
      },

      onAdd: function (map) {
          var controlName = 'gin-control-zoom',
              container = global.L.DomUtil.create('div', controlName + ' leaflet-bar'),
              options = this.options;

          this._zoomInButton = this._createButton(options.zoomInText, options.zoomInTitle,
          controlName + '-in', container, this._zoomIn);
          this._zoomHomeButton = this._createButton(options.zoomHomeText, options.zoomHomeTitle,
          controlName + '-home', container, this._zoomHome);
          this._zoomOutButton = this._createButton(options.zoomOutText, options.zoomOutTitle,
          controlName + '-out', container, this._zoomOut);

          this._updateDisabled();
          map.on('zoomend zoomlevelschange', this._updateDisabled, this);

          return container;
      },

      onRemove: function (map) {
        map.off('zoomend zoomlevelschange', this._updateDisabled, this);
      },

      _zoomIn: function (e) {
        this._map.zoomIn(e.shiftKey ? 3 : 1);
      },

      _zoomOut: function (e) {
        this._map.zoomOut(e.shiftKey ? 3 : 1);
      },

      _zoomHome: async function (e) {
        map.setView(global.L.LatLngFromGeoJSON(await getCurrentPosition()), 14);
      },

      _createButton: function (html, title, className, container, fn) {
        var link = global.L.DomUtil.create('a', className, container);
        link.innerHTML = html;
        link.href = '#';
        link.title = title;

        global.L.DomEvent
          .on(link, 'mousedown dblclick', global.L.DomEvent.stopPropagation)
          .on(link, 'click', global.L.DomEvent.stop)
          .on(link, 'click', fn, this)
          .on(link, 'click', this._refocusOnMap, this);

        return link;
      },

      _updateDisabled: function () {
        var className = 'leaflet-disabled';

        global.L.DomUtil.removeClass(this._zoomInButton, className);
        global.L.DomUtil.removeClass(this._zoomOutButton, className);

        if (map._zoom === map.getMinZoom()) {
          global.L.DomUtil.addClass(this._zoomOutButton, className);
        }
        if (map._zoom === map.getMaxZoom()) {
          global.L.DomUtil.addClass(this._zoomInButton, className);
        }
      }
  });
  // add the new control to the map
  var zoomHome = new global.L.Control.zoomHome();
  zoomHome.addTo(map);
}
