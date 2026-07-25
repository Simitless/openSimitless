import { Meteor } from 'meteor/meteor';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import { GlobalValues } from '/imports/database/collections/globalValues.js';
import { currentVersionKey } from '../deployVersionKey.js';

Meteor.deployDate = new ReactiveVar();
Meteor.updateAvailable = new ReactiveVar(false);

Meteor.startup(function(){
  // Meteor.defer(()=>{
    Meteor.call('lastDeployedDate', (error, data) => {
      console.log("Last deployed date retrieved", data);
      Meteor.deployDate.set(data);
    });

    Meteor.subscribe('lastDeployed');
    Meteor.setTimeout(()=>{
      Tracker.autorun(()=>{
        const lastUpdateRecord = GlobalValues.findOne({key: currentVersionKey});
        const lastUpdateDeploy = Meteor.deployDate.get();
        console.log("testing if update is available", lastUpdateRecord, lastUpdateDeploy);
        if(lastUpdateRecord && lastUpdateRecord.value && lastUpdateDeploy){
          if(lastUpdateRecord.value != lastUpdateDeploy){
            console.log("PLATFROM UPDATED", {lastUpdateRecord: lastUpdateRecord.value, lastUpdateDeploy});
            // get the option to remotely force reload or force reload when last update is more than 7 days old
            if(lastUpdateRecord.force || (lastUpdateDeploy && lastUpdateRecord.value && ( (new Date(lastUpdateDeploy)) - (new Date(lastUpdateRecord.value)) < 604800000 /*1000*60*60*24*7 = 1 week in ms*/  ))){
              console.log("FORCING PAGE UPDATE RELOAD", {
                force: lastUpdateRecord.force,
                lastUpdateDeploy,
                lastUpdateRecord: lastUpdateRecord.value,
                lastUpdateDeployDate: new Date(lastUpdateDeploy),
                lastUpdateRecordDate: new Date(lastUpdateRecord.value),
                oldAutoForce: lastUpdateDeploy && lastUpdateRecord.value && ( (new Date(lastUpdateDeploy)) - (new Date(lastUpdateRecord.value)) < 604800000),
                difference: lastUpdateDeploy && lastUpdateRecord.value && ( (new Date(lastUpdateDeploy)) - (new Date(lastUpdateRecord.value))),
              });
              Meteor.setTimeout(()=>{
                location.reload();
              }, Math.floor(Math.random() * 300000)); // refresh everybody within 5 minutes. (not instantly as it may overload the server)
            }else{
              Meteor.updateAvailable.set(true);
            }
          }
        }
      });
    }, 300000); // wait 5m (300s) before to start checking for updates through a passive subscription
  // });
});
