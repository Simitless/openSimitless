import { Meteor } from 'meteor/meteor';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { HistorySessions, UsersHistory } from '/imports/database/collections/usershistory.js';
import { Applications } from '/imports/database/collections/applications.js';
import { EditLocks } from '/imports/database/collections/editlocks.js';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { UserStatus } from '/imports/tools/userStatus/server/';
import {check, Match} from '/imports/security/extendCheck.js';
import { geoip } from '/imports/tools/geoip/server/geoip.js';


//We need to force a logout because it doesnt logout users on server restart
Meteor.startup(function () {
  //update all sessions to "closed" since server restarted and connections were aborted anyway
  //also sets logoutId and Time as "server_restart" since it was caused by server itself
  console.log("RESET close up historical sessions", HistorySessions.update({logOutTime: {$exists: false}}, { $set: { logOutId: "server_restart", logOutTime: (new Date()).toISOString() } }, { multi: true }));
  console.log("RESET applications sessions", Applications.update({$or: [{sessions: {$exists: true}},{waiting: {$exists: true}}]}, {$unset: {sessions: null, waiting: null}}, {multi: true}));
  console.log("RESET workspaces sessions and locks", Workspaces.update({$or: [{sessions: {$exists: true}},{waiting: {$exists: true}}]}, {$unset: {sessions: null, waiting: null}}, {multi: true}));
  console.log("RESET edit locks", EditLocks.remove({}));
  console.log("RESET user status connections", UserStatus.connections.remove({}));
});

UserStatus.connections.find().observe({
  added: function(connection){
    //console.log("OBSERVER 4 ADDED");
    if(connection.ipAddr && connection.userAgent){
      console.log("CONNECTION added", connection.ipFwd); //JSON.stringify(connection)
      const startTime = (new Date()).toISOString();
      const multi = (UserStatus.connections.find({ userId: connection.userId }).count() > 1); //if there are multiple connections from the same user, we set bool to true //  _id: { $not: connection._id }
      UserStatus.connections.update({_id: connection._id}, {$set: {startTime, multi}});

      connection.startTime = startTime;
      connection.multi = multi;
      connection.id = connection._id;

      HistorySessions.upsert({id: connection._id}, {$set: _.omit(connection,"_id")}); // insert session directly in history so it's not lost in case of server restart
    }else{
      console.log("CONNECTION", connection._id," no ip neither user agent");
    }
  },
  removed: function(connection){
    //console.log("OBSERVER 4 REMOVED");
    console.log("CONNECTION removed", connection.ipFwd); //JSON.stringify(connection)
    connection.logOutId = connection._id;
    connection.logOutTime = (new Date()).toISOString();
    connection.id = connection._id;

    Applications.update({$or: [{sessions: connection._id},{waiting: connection._id}]}, { $pull: { sessions: connection._id, waiting: connection._id} }, {multi: true});
    Workspaces.update({$or: [{sessions: connection._id},{waiting: connection._id}]}, { $pull: { sessions: connection._id, waiting: connection._id}}, {multi: true});

    //while the status is set to closed we know user logged out completely so we can move his session to history and delete the current session
    //to allow it to be filled with a new one and to avoid miunderstandings
    HistorySessions.upsert({id: connection._id}, {$set: _.omit(connection,"_id")});

    // remove field locks
    EditLocks.remove({connectionId: connection._id});
  }
});


function updateWhenCreated(collection, idFilter, values){
  const foundItem = collection.findOne(idFilter, {fields: {_id: 1}});
  if(foundItem){
    collection.update({_id: foundItem._id}, {$set: values});
  }else{
    console.log("WAIT FOR COLLECTION ", collection && collection._name, idFilter);
    const cursor = collection.find(idFilter);
    const collectionObserver = cursor.observeChanges({
      added: (id, fields)=>{
        Meteor.defer(()=>{
          //console.log("OBSERVER 5 ADDED");
          collection.update({_id: id}, {$set: values});
          console.log("STOP WAITING FOR COLLECTION ", JSON.stringify({ collectionName: collection && collection._name, filters: idFilter}));
          collectionObserver.stop();
          // if(collectionObserver)
          // else console.warn("collectionObserver not defined in tracking.js:64");
        });
      }
    });
  }
}

Meteor.onConnection(function(connection){
  Meteor.defer(async ()=>{ // need to defer as this.connection in method does not seem to be created at the time of searching
    if(connection.httpHeaders["x-forwarded-for"]){ // in case the connection is phantomJS from 127.0.0.1, don't get geoip
      const values = {
        lang: connection.httpHeaders['accept-language'],
        ipFwd: connection.httpHeaders["x-forwarded-for"],
        // geoData: resp.data,
      };
      const geolocation = await geoip(values.ipFwd);//Meteor.call('geoip')
      console.log("geoIP result", JSON.stringify(geolocation), values.ipFwd);
      if(geolocation){
        values.geoData = geolocation;
      }
      updateWhenCreated(UserStatus.connections, {_id: connection.id}, values);
      updateWhenCreated(HistorySessions, {id: connection.id}, values);
    }
  });
});

Meteor.methods({
  setSessionSource: function(sources){
    SimLog.path({sources});
    this.unblock();
    check(sources, Match.ObjectIncluding({
      query: Match.Maybe(Object),
      location: Match.Maybe(Match.ObjectIncluding({
        host: Match.Maybe(String),
        origin: Match.Maybe(String),
        href: Match.Maybe(String),
        origin: Match.Maybe(String),
        pathname: Match.Maybe(String),
        port: Match.Maybe(String),
        protocol: Match.Maybe(String),
        search: Match.Maybe(String),
        hash: Match.Maybe(String),
      })),
      referrer: Match.Maybe(String),
      ref: Match.Maybe(String),
      utm: Match.Maybe(Object, String),
      key: Match.Maybe(String)
    }));
    const data = {};
    ["query", "location", "referrer", "ref", "utm", "key"].forEach((m)=>{
      if(sources[m]) data["src."+m] = sources[m];
    });
    // console.log("SET SESSION SOURCE", data);

    // keep track of referrers
    console.log("update referrer", Meteor.userId(), sources.ref, !!sources.ref && sources.ref.length > 2 && sources.ref.startsWith('R-'));
    if(!!sources.ref && sources.ref.length > 2 && sources.ref.startsWith('R-')){
      Meteor.users.update({_id: Meteor.userId()}, {$set: {lastReferrer: sources.ref}, $addToSet: {allReferrers: sources.ref}});
    }

    updateWhenCreated(HistorySessions, {id: this.connection.id}, data);
  },
  setSessionUser: function(userInfo){
    SimLog.path({userInfo});
    // TODO check input is allowable
    this.unblock();
    check(userInfo, {username: Match.Maybe(String), name: Match.Maybe(String), id: Match.DocumentId})
    updateWhenCreated(HistorySessions, {id: this.connection.id}, {user: userInfo});
  },
  setSessionLocale: function(locale){
    SimLog.path({locale, avail: Locale.availableLanguages});
    this.unblock();
    check(locale, Match.OneOf(...Locale.availableLanguages));
    updateWhenCreated(HistorySessions, {id: this.connection.id}, {locale});
  },
  setSessionUrl: function(lastUrl){
    SimLog.path({lastUrl});
    this.unblock();
    check(lastUrl, String);
    updateWhenCreated(HistorySessions, {id: this.connection.id}, {lastUrl});
  },
  recordPageTimeStats: function(timeStats){
    SimLog.path({timeStats});
    this.unblock();
    check(timeStats, Match.ObjectIncluding({
      pageComplete: Match.Maybe(Number),
      responseTime: Match.Maybe(Number),
      domComplete: Match.Maybe(Number),
      dns: Match.Maybe(Number),
      ttfb: Match.Maybe(Number),
      tti: Match.Maybe(Number),
      codeVersion: Match.Maybe(String),
      downlink: Match.Maybe(Number),
      downloadMax: Match.Maybe(Number),
      effectiveType: Match.Maybe(String),
      rtt: Match.Maybe(Number),
    }));
    // TODO check input is allowable
    updateWhenCreated(HistorySessions, {id: this.connection.id}, {timeStats});
  },
});
