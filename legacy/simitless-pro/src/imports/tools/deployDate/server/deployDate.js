import path from 'path'
import fs from 'fs'; // DO NOT INCLUDE AS A PACKAGE IN NPM https://status.npmjs.org/incidents/dw8cr1lwxkcr
import { GlobalValues } from '/imports/database/collections/globalValues.js';
import { SimLog } from '/imports/tools/simlog.js';
import { currentVersionKey } from '../deployVersionKey.js';


Meteor.startup(function(){
  Meteor.deployDate = (new Date(fs.statSync(path.resolve('.')+'/config.json').mtime)).toISOString();
  GlobalValues.upsert({key: currentVersionKey}, {key: currentVersionKey, value: Meteor.deployDate});

  Meteor.methods({
    lastDeployedDate: function() {
      return Meteor.deployDate;
    },
  });


  Meteor.publish('lastDeployed', function () {
    SimLog.publish(this, {});
    return GlobalValues.find({key: currentVersionKey});
  });

});
