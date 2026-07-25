import { Meteor } from 'meteor/meteor';

export const SimLog = { // import { SimLog } from '/imports/tools/simlog.js';
  inline: function(logString, ...args){
    try{
      console.log("INLINE LOG", logString);
      return args;
    }catch(e){
      console.error("Caught error in simlog utility (inline)", e, {logString, args});
    }
  },
  _showPath: true,
  path: function(argObj, moreInfo){
    try{
      if(SimLog._showPath){
        let userId = argObj && argObj.callerId || "[DEFERRED/SERVER CALL]";
        try{ userId = (Meteor.userId() || this.userId || (Meteor.isServer && !Meteor.userId() && "SERVER CALL") || "UNCONNECTED")}catch(e){/* do nothing, just default message will stay, we mostly want to prevent a failed execution just because of logging */};

        const origin = new Error().stack.split("\n")[2].trim().replace("at ",""); //.split(" (")[0]
        if(origin == "Promise.asyncApply") origin = new Error().stack.split("\n")[3].trim().replace("at ","");//.split(" (")[0]
        if(origin == "Promise.asyncApply") origin = new Error().stack.split("\n")[2].trim().replace("at ","");

        console.log( "PATH",
          // new Error().stack.split("\n")[2].trim(),
          origin.replace("Promise.asyncApply", "PROMISE ")
                .replace("DDPCommon.MethodInvocation.", "METHOD ")
                .replace("d.MethodInvocation.", "METHOD ")
                .replace("MethodInvocation.", "METHOD ")
                .replace("[object Object].Meteor.methods", "METHOD ")
                .replace("Object", "FUNCTION "),
          {userId},
          moreInfo || "",
          argObj && JSON.stringify(argObj) || "",
        );
      }
    }catch(e){
      console.error("Caught error in simlog utility (path)", e, {argObj, moreInfo});
    }
  },
  _showPublish: true,
  publish: function(publication, argObj){ // log(" PUBLISH", (this.userId || "UNCONNECTED USER") ,this._name, JSON.stringify(arguments));
    try{
      if(SimLog._showPublish){
        console.log("PUBLISH", publication.connection.httpHeaders['x-forwarded-for'], (publication.userId || "UNCONNECTED"), publication._name, argObj && JSON.stringify (argObj) || "");
      }
    }catch(e){
      console.error("Caught error in simlog utility (publish)", e, {publication, argObj});
    }
  },
  _showPublishComposite: true,
  publishComposite: function(publication, compositeName, argObj){ // log(" PUBLISH", (this.userId || "UNCONNECTED USER") ,this._name, JSON.stringify(arguments));
    try{
      if(SimLog._showPublish){
        console.log("PUBLISH", publication.connection.httpHeaders['x-forwarded-for'], (publication.userId || "UNCONNECTED"), publication._name, compositeName, argObj && JSON.stringify (argObj) || "");
      }
    }catch(e){
      console.error("Caught error in simlog utility (publishComposite)", e, {publication, compositeName, argObj});
    }
  },
  _showEvents: Meteor.isDevelopment,
  event: function(event, template, directContext){
    try{
      if(SimLog._showEvents){
        let userId = "[deferred call]";
        try{ userId = (Meteor.userId() || this.userId || (Meteor.isServer && !Meteor.userId() && "SERVER CALL") || "UNCONNECTED")}catch(e){/* do nothing, just default message will stay, we mostly want to prevent a failed execution just because of logging */};

        console.log("EVENT", new Error().stack.split("\n")[3].trim(), {userId}, {"event.target.value(s)": (Meteor.isDevelopment)? event && event.target && (event.target.value || event.target.values) : "", template, "this": directContext}) || "";
      }
    }catch(e){
      console.error("Caught error in simlog utility (event)", e, {event, template, directContext});
    }
  },
  _showCatch: true,
  catch: function(error){
    try{
      if(SimLog._showCatch){
        console.log("CATCH ERROR", error.error || error.message, error.reason, JSON.stringify(error));
      }
    }catch(e){
      console.error("Caught error in simlog utility (catch)", e, {error});
    }
  },
  _showTimeout: false,
  timeout: function(...args){
    try{
      if(SimLog._showTimeout){
        console.log("TR ", ...args);
      }
    }catch(e){
      console.error("Caught error in simlog utility (timeout)", e, {args});
    }
  },
  _showIn: false,
  findIn: function(...args){
    try{
      if(SimLog._showIn){
        console.log("IN", new Error().stack.split("\n")[2].trim() , "find $in", ...args);
      }else if(!_.isArray(args[0])){
        console.log("IN NOT ARRAY", new Error().stack.split("\n")[2].trim() , "find $in", ...args);
      }
    }catch(e){
      console.error("Caught error in simlog utility (findIn)", e, {args});
    }
  },
  _showDebug: false,
  debug: function(...args){
    try{
      if(SimLog._showDebug){
        console.log("DEBUG", ...args);
      }
    }catch(e){
      console.error("Caught error in simlog utility (debug)", e, {args});
    }
  },
  _showLegacy: Meteor.isDevelopment,
  legacy: function(...args){
    try{
      if(SimLog._showLegacy){
        console.log("LEGACY COMPATIBILITY CODE CALLED", {stack: new Error().stack, args});
        // console.log("LEGACY COMPATIBILITY CODE CALLED (" + source[2].split("(")[0].split("at")[1].trim() + ")", source[3].trim(), ...args); // crashes on firefox as there's no 'at'...
      }
    }catch(e){
      console.error("Caught error in simlog utility (legacy)", e, {args});
    }
  },
  _showCheckPoints: false,
  checkpoint: function(...args){
    try{
      if(SimLog._showCheckPoints){
        console.log("CHECK", ...args);
      }
    }catch(e){
      console.error("Caught error in simlog utility (checkpoint)", e, {args});
    }
  },
  _showAuthSource: false,
  auth: function(sourceId, value, ...args){
    try{
      if(SimLog._showAuthSource){
        console.log("AUTH", sourceId, value, args);
      }
      return value;
    }catch(e){
      console.error("Caught error in simlog utility (auth)", e, {sourceId, value, args});
    }
  },
  _showStripe: true,
  stripe: function(...args){
    try{
      if(SimLog._showStripe){
        console.log("STRIPE", ...args);
      }
    }catch(e){
      console.error("Caught error in simlog utility (stripe)", e, {args});
    }
  },
  dev: function(...args){
    try{
      if(Meteor.isDevelopment){
        console.log(...args);
      }
    }catch(e){
      console.error("Caught error in simlog utility (dev)", e, {args});
    }
  },

  showAll: function(){
    SimLog._showPath = true;
    SimLog._showPublish = true;
    SimLog._showPublishComposite = true;
    SimLog._showEvents = true;
    SimLog._showCatch = true;
    SimLog._showTimeout = true;
    SimLog._showIn = true;
    SimLog._showDebug = true;
    SimLog._showCheckPoints = true;
    SimLog._showStripe = true;
  }
}

// SimLog.showAll(); //DEBUG START ENABLE
if(Meteor.isServer || Meteor.isDevelopment){
  if(!global.DEV) global.DEV = {};
  global.DEV.SimLog = SimLog;
}
