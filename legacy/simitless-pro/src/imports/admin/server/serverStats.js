import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import ServerStats from '/imports/tools/serverstats/';
import { Facts } from 'meteor/facts-base';
import { SystemRoles } from '/imports/security/systemRoles.js';

let serverStats = null;
let resetTimeout = null;

Meteor.methods({
  getStats: function(){
    if(Meteor.isDevelopment) SimLog.path({});
    SystemRoles.checkIsInSystemRole(Meteor.user(), 'simitless-status');
    
    if(!serverStats){ // if serverStats collection is not started, start it
      serverStats = new ServerStats();      
    }
    
    // plan to stop collection automatically 1 minute after it is last called
    if(resetTimeout) Meteor.clearTimeout(resetTimeout);
    resetTimeout = Meteor.setTimeout(()=>{
      serverStats.destroy();
      serverStats = null;
    }, 60000) // 2 minutes;
    
     const stats = serverStats && serverStats.stats() || {};
     
     stats.facts = Facts._factsByPackage;
     return stats;
  },
});