import { DataMigration } from '/imports/data/input/dataMigration.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Meteor } from 'meteor/meteor';

//console.log("LOAD dataMigration.test.js");

describe('DataMigration', async function () {
  const testData = {
    "string": "18,11,1984",
    "id": "jompueSqpSfRr3A5v",
    "boolean": true,
    "number": 1131251258454,
    "date": "1984-11-18",
    "datetime": "1984-11-18T05:10:30.512Z",
    "event": "1984-11-18T05:10:30.512Z/PT30M",
    "file": {
      url: "test",
      name: "filename",
      size: 123,
      lastModified: "1984-11-18T05:10:30.512Z",
    },
    "position": {
      type: 'Point',
      coordinates: [25,30]
    },
    "array.string": ["18","11","84"],
    "array.id": ["JngupZKXSWovt4oMJ","utXs5zovCBsfxhhrR"],
    "array.boolean": [false, true, true],
    "array.number": [18,11,84],
    "array.date": ["1984-10-18","1987-11-03","1987-11-03"],
    "array.datetime": ["1984-11-18T05:10:30.512Z", "1987-11-03T08:35:20.386Z", "2002-03-25T21:15:55.843Z"],
    "array.event": ["1984-11-18T05:10:30.512Z/PT30M", "1987-11-03T08:35:20.386Z/PT30M", "2002-03-25T21:15:55.843Z/PT30M"],
    "array.file": [{
        url: "test1",
        name: "filename1",
        size: 123,
        lastModified: "1984-11-18T05:10:30.512Z",
      },
      {
        url: "test2",
        name: "filename2",
        size: 123,
        lastModified: "1984-11-18T05:10:30.512Z",
      }
    ],
    "array.position": [
      {
        type: 'Point',
        coordinates: [25,30]
      },
      {
        type: 'Point',
        coordinates: [-15,40]
      }
    ],
  };

  for (let toType of SystemFields.storeAsTypes) { // for(let toType of SystemFields.storeAsTypes){
    for (let fromType of SystemFields.storeAsTypes) { // for(let fromType of SystemFields.storeAsTypes){
      if(fromType.indexOf('file') == -1){ // if from file, ignore for now as we don't have the base structure for that (AWS S3 calls not simulated) // TODO add simulation for AWS so that we can auto-test
        const converter = await DataMigration.getConverter(fromType, toType);
        // check if functions exist
        it(`migrates function for data stored as ${fromType} to ${toType} is present and basic test runs`, function (){
          if(converter){
            converter.fn(testData[fromType]); // throws error if there is a problem in code
          }else throw new Error(`MIGRATION FUNCTION NOT FOUND ${fromType} to ${toType}`);
        });

        it(`converter that indicates not lossy returns the same test value when reverted for ${fromType} to ${toType}`, async function (){
          if(converter){
            if(!converter.lossy){ // if the converter is indicated as not lossy only
              if(fromType.indexOf('file') == -1){ // if from file, ignore for now as we don't have the base structure to test for that (AWS S3 calls not simulated)
                if((await DataMigration.getConverter(toType,fromType)).fn(converter.fn(testData[fromType])) == testData[fromType]){
                  return true;
                }else throw new Error(`UN-LOSSY FUNCTION IS ACTUALLY LOSSY - ${fromType} to ${toType}`)
              }
            }
          }else throw new Error(`MIGRATION FUNCTION NOT FOUND - ${fromType} to ${toType}`);
        });
      }
    }
  }
});
