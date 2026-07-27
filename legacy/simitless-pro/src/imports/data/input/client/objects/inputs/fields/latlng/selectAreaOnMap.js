import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Random } from 'meteor/random';
import { loadMap, initMap, initHomeButton } from '/imports/tools/maps/client/loadMap.js';
import { getCurrentPosition } from '/imports/tools/client/getCurrentPosition.js';
import './selectMap.css';
import './selectAreaOnMap.html';


Template.selectAreaOnMap.onCreated(function(){
  this.mapElementId = 'map_'+Random.id();
  this.selectedValue = new ReactiveVar(this.data.initialValue);
});

Template.selectAreaOnMap.onRendered(async function(){
  const L = await loadMap();
  const latLng = L.LatLngFromGeoJSON(this.selectedValue.get()) || L.LatLngFromGeoJSON(await getCurrentPosition());

  await Promise.all([
    import('/node_modules/leaflet-draw/dist/leaflet.draw.js'),
    import('/imports/tools/maps/client/leaflet.draw.css')
  ]);

  Meteor.setTimeout(() => {
    this.map = L.map(this.find('#'+this.mapElementId), {
      zoomControl: false
    }).setView(latLng, 12);

    initHomeButton(this.map);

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
    }).addTo(this.map)

    initMap(this.map);

    // Initialise the FeatureGroup to store editable layers
    this.editableLayers = new L.FeatureGroup().addTo(this.map);

    // Initialise the draw control and pass it the FeatureGroup of editable layers

    L.drawLocal = {
    	draw: {
    		toolbar: {
    			actions: {
    				title: '', //Cancel drawing
    				text: '×'
    			},
    			finish: {
    				title: '', //Finish drawing
    				text: '✔'
    			},
    			undo: {
    				title: '', //Delete last point drawn
    				text: '🗑'
    			},
    			buttons: {
    				polyline: 'Draw a polyline',
    				polygon: 'Draw a polygon',
    				rectangle: 'Draw a rectangle',
    				circle: 'Draw a circle',
    				marker: 'Draw a marker',
    				circlemarker: 'Draw a circlemarker'
    			}
    		},
    		handlers: {
    			circle: {
    				tooltip: {
    					start: 'Click and drag to draw circle.'
    				},
    				radius: 'Radius'
    			},
    			circlemarker: {
    				tooltip: {
    					start: 'Click map to place circle marker.'
    				}
    			},
    			marker: {
    				tooltip: {
    					start: 'Click map to place marker.'
    				}
    			},
    			polygon: {
    				tooltip: {
    					start: 'Click to start drawing shape.',
    					cont: 'Click to continue drawing shape.',
    					end: 'Click first point to close this shape.'
    				}
    			},
    			polyline: {
    				error: '<strong>Error:</strong> shape edges cannot cross!',
    				tooltip: {
    					start: 'Click to start drawing line.',
    					cont: 'Click to continue drawing line.',
    					end: 'Click last point to finish line.'
    				}
    			},
    			rectangle: {
    				tooltip: {
    					start: 'Click and drag to draw rectangle.'
    				}
    			},
    			simpleshape: {
    				tooltip: {
    					end: 'Release mouse to finish drawing.'
    				}
    			}
    		}
    	},
    	edit: {
    		toolbar: {
    			actions: {
    				save: {
    					title: '', //Save changes
    					text: '✔'
    				},
    				cancel: {
    					title: '', //Cancel editing, discards all changes
    					text: '×'
    				},
    				clearAll: {
    					title: 'Clear all layers',
    					text: 'Clear All'
    				}
    			},
    			buttons: {
    				edit: 'Edit layers',
    				editDisabled: 'No layers to edit',
    				remove: 'Delete layers',
    				removeDisabled: 'No layers to delete'
    			}
    		},
    		handlers: {
    			edit: {
    				tooltip: {
    					text: 'Drag handles or markers to edit features.',
    					subtext: 'Click cancel to undo changes.'
    				}
    			},
    			remove: {
    				tooltip: {
    					text: 'Click on a feature to remove.'
    				}
    			}
    		}
    	}
    };

    this.drawControl = new L.Control.Draw({
      draw: {
        polyline: false,
        polygon: {
          allowIntersection: false // Restricts shapes to simple polygons
        },
        // rectangle: {  // enabled by default, no special option
        //   shapeOptions: {
        //     clickable: false
        //   }
        // },
        circle: false,
        marker: false,
        circlemarker: false,
      },
    	edit: {
    		featureGroup: this.editableLayers,
        remove: false,
    	}
    });
    this.map.addControl(this.drawControl);

    this.map.on("draw:created", (event) => {
      console.log("event", event.layer);
      this.selectedValue.set(event.layer.toGeoJSON().geometry);

      // clone coords values into an array to return to filter
      this.data.updateValue(this.selectedValue.get().coordinates[0]); //.map(c => [c[0],c[1]])
      // this.editableLayers.addLayer(event.layer);
    });

    console.log("this.editableLayers", this.editableLayers);

    this.autorun(()=>{
      const value = this.selectedValue.get();
      if(value && value.type == 'Polygon'){
        this.editableLayers.clearLayers();
        this.polygon = new L.Polygon(value.coordinates[0].map(c => new L.LatLng(c[1], c[0])), {
          weight: 1,
          fillOpacity: 0.5,
          color: '#8CC152',
        });
        console.log("AUTORUN ADD POLYS", {value, polygon: this.polygon, layer: this.editableLayers});
        this.editableLayers.addLayer(this.polygon);
      }
      // this.map.flyTo(L.LatLngFromGeoJSON(this.selectedValue.get()));
      console.log("UPDATE MAP", this.map);
    });
  }, 1000);
});

Template.selectAreaOnMap.onDestroyed(function(){
  this.map && this.map.remove();
});

Template.selectAreaOnMap.events({
  // 'click .event_closePopup': function(event, template){
  //   stopEvent(event, template, this);
  //   template.data.close();
  // },
  // 'click .event_saveValue': function(event, template){
  //   stopEvent(event, template, this);
  //   template.data.updateValue(template.selectedValue.get());
  //   template.data.close();
  // }
});
