let processingStarted = null;
let clientLocation = null;

function getClientLocationWhenReady(resolve, reject, i = 0){
  if(clientLocation){
    return resolve(clientLocation);
  }else{
    if(i > 20){
      reject(new Error('Localization delay expired'));
    }else{
      setTimeout(() => {
        getClientLocationWhenReady(resolve, reject, ++i);
      }, 500);
    }
  }
}


function processLocationOnce(){
  return new Promise(async (resolve, reject) => {
    try{
      if(processingStarted){
        resolve(clientLocation || await new Promise(getClientLocationWhenReady));
      }else{
        processingStarted = true;
        const loc = await $.ajax({
          url: "https://geolocation-db.com/jsonp",
          jsonpCallback: "callback",
          dataType: "jsonp",
        });
        // if(loc.country_code !== 'Not found'){
          clientLocation = loc.country_code;
          resolve(clientLocation);
        // }else{
        //   clientLocation = 'Not found';
        // }
      }
    }catch(e){
      try{
        clientLocation = await Meteor.callAsync('geoip');
        resolve(clientLocation);
      }catch(e){
        reject(e);
      }
    }
  });
}

export async function getLocation(){
  return clientLocation || await processLocationOnce();
}
