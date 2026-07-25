import { Locale } from '/imports/locales/';

export const defaultLocation = {longitude: 2.294029,latitude: 48.858532};

export const geolocationOptions = {
  enableHighAccuracy: true,
  maximumAge        : 3600000, // 1h old data max
  timeout           : 60000, // 60 seconds wait time max
};

 // extracted from '@derhuerst/browser-location' to be able to change timeout
function getPosition (){ //TODO fallback on geoip method call
  return new Promise((resolve, reject) => {
  	if (!("geolocation" in navigator)) {
  		return reject(new Error('geolocation api not supported'));
  	}
  	navigator.geolocation.getCurrentPosition(
      _.once((loc) => { resolve(_.compactObject(loc.coords)); }),
      _.once((err) => { reject(err || new Error('unknown error from Geolocation')) }),
      geolocationOptions
    );
  });
};

export function roundCoordinatesValue(value){
  return Math.round(value*1000000)/1000000;
}

export async function getCurrentPosition(){
  try{
    return makeStorablePosition(await getPosition() || defaultLocation);
  }catch(error){
    console.warn(Locale.translate('no_location'));
    return {
      type:'Point',
      coordinates: [defaultLocation.longitude, defaultLocation.latitude],
    };
  }
}

export function makeStorablePosition(geolocationCoords){
  return {
    type:'Point',
    coordinates: [
      roundCoordinatesValue(geolocationCoords.longitude),
      roundCoordinatesValue(geolocationCoords.latitude)
    ],
    accuracy: geolocationCoords.accuracy || undefined
  };
}
