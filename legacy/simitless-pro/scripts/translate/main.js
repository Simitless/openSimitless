// npm i translate-json-object

// Require the module and instantiate instance
var TJO = require('translate-json-object')();

// Choose the service to use google/yandex,
// if you provide both yandex will be used as the default
TJO.init({
  googleApiKey: "AIzaSyCLki5jmIqJK15lJ_Ulw2ogBusMYskAcG8"
});

// An example scenario (json) object
var values = {

};
// check on that for future use / read/write json files
//https://stackabuse.com/reading-and-writing-json-files-with-node-js/

// Translate method takes (source object, and language code)
TJO.translate(values, 'fr')
  .then(function(data) {
    console.log(JSON.stringify(data));
  }).catch(function(err) {
    console.log('error ', err)
  });
