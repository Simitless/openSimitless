import { HTTP } from 'meteor/http';

export async function geoip(ip){ // import { geoip } from '/imports/tools/geoip/server/geoip.js';
  if(ip == '127.0.0.1'){
    return {"country_code":"Home","country_name":"Home","city":"Home","postal":"00000","latitude":0,"longitude":0,"IPv4":"127.0.0.1","state":"Home"};
  }else{
    const response = await HTTP.post('https://geolocation-db.com/json/'+ip.split(',')[0].trim()); // ensure only one ip address is sent
    if(response.statusCode == 200){
      const location = JSON.parse(response.content);
      // console.log('location detected', location);
      if(location.country_code !== 'Not found')
      return location;
    }else{
      if(Meteor.isDevelopment){
        console.log('error in geoip', response);
      }else{
        Meteor.call("sendFeedbackEmail", "SIMITLESS SYSTEM", "GEOIP max quotas reached?", "Max quotas may have been reached using https://geolocation-db.com/. "+ response.status, function(error, result){
          if(error) console.error(error); // need to call it explicitely as processErrorLoc generator and processError does not exists at the moment of declaration of connection an this is on the server side
        });
      }
      // throw new Meteor.Error('Localization error: '+ response.status);
    }
  }
}

Meteor.methods({
  'geoip': async function () {
    const ip = (this.connection && (this.connection.clientAddress || (this.connection.httpHeaders && this.connection.httpHeaders["x-forwarded-for"])));
    console.log("geoip DEBUG", this.connection);
    if(ip){
      return await geoip(ip);
    }else{
      console.log("GEOIP, no IP for connection, ignoring", this.connection);
    }
  },
});
