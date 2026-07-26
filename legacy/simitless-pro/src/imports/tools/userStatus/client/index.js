import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Tracker } from 'meteor/tracker';
import TimeSync from '/imports/tools/timesync/client/';

// based on "https://github.com/mizzao/meteor-user-status.git"

/*
  The idle monitor watches for mouse, keyboard, and blur events,
  and reports idle status to the server.

  It uses TimeSync to report accurate time.

  Everything is reactive, of course!
*/
let monitorId = null;
let idle = false;
let lastActivityTime = void 0;

const monitorDep = new Deps.Dependency;
const idleDep = new Deps.Dependency;
const activityDep = new Deps.Dependency;

let focused = true;

const MonitorInternals = {
  idleThreshold: null,
  idleOnBlur: false,
  computeState: function(lastActiveTime, currentTime, isWindowFocused) {
    const inactiveTime = currentTime - lastActiveTime;
    if (MonitorInternals.idleOnBlur && !isWindowFocused) {
      return true;
    }
    if (inactiveTime > MonitorInternals.idleThreshold) {
      return true;
    } else {
      return false;
    }
  },
  connectionChange: function(isConnected, wasConnected) {
    if (isConnected && !wasConnected && idle) {
      return MonitorInternals.reportIdle(lastActivityTime);
    }
  },
  onWindowBlur: function() {
    focused = false;
    return monitor();
  },
  onWindowFocus: function() {
    focused = true;
    return monitor(true);
  },
  reportIdle: function(time) {
    return Meteor.call("user-status-idle", time);
  },
  reportActive: function(time) {
    return Meteor.call("user-status-active", time);
  }
};

function start(settings) {
  if (!TimeSync.isSynced()) {
    throw new Error("Can't start idle monitor until synced to server");
  }
  if (monitorId) {
    throw new Error("Idle monitor is already active. Stop it first.");
  }
  settings = settings || {};
  MonitorInternals.idleThreshold = settings.threshold || 60000;
  const interval = Math.max(settings.interval || 1000, 1000);
  MonitorInternals.idleOnBlur = settings.idleOnBlur != null ? settings.idleOnBlur : false;
  monitorId = Meteor.setInterval(monitor, interval);
  monitorDep.changed();
  if (lastActivityTime == null) {
    lastActivityTime = Deps.nonreactive(function() {
      return TimeSync.serverTime();
    });
    activityDep.changed();
  }
  monitor();
};

function stop() {
  if (!monitorId) {
    throw new Error("Idle monitor is not running.");
  }
  Meteor.clearInterval(monitorId);
  monitorId = null;
  lastActivityTime = void 0;
  monitorDep.changed();
  if (idle) {
    idle = false;
    idleDep.changed();
    MonitorInternals.reportActive(Deps.nonreactive(function() {
      return TimeSync.serverTime();
    }));
  }
};

function monitor(setAction) {
  if (!monitorId) {
    return;
  }
  const currentTime = Deps.nonreactive(function() {
    return TimeSync.serverTime();
  });
  if (currentTime == null) {
    return;
  }
  if (setAction && (focused || !MonitorInternals.idleOnBlur)) {
    lastActivityTime = currentTime;
    activityDep.changed();
  }
  const newIdle = MonitorInternals.computeState(lastActivityTime, currentTime, focused);
  if (newIdle !== idle) {
    idle = newIdle;
    idleDep.changed();
  }
};

function touch() {
  if (!monitorId) {
    Meteor._debug("Cannot touch as idle monitor is not running.");
    return;
  }
  return monitor(true);
};

function isIdle() {
  idleDep.depend();
  return idle;
};

function isMonitoring() {
  monitorDep.depend();
  return monitorId != null;
};

function lastActivity() {
  if (!isMonitoring()) {
    return;
  }activityDep.depend();
  return lastActivityTime;
};

Meteor.startup(function() {
  var wasConnected;
  window.addEventListener("click", function() {
    return monitor(true);
  });
  window.addEventListener("keydown", function() {
    return monitor(true);
  });
  window.addEventListener("blur", MonitorInternals.onWindowBlur);
  window.addEventListener("focus", MonitorInternals.onWindowFocus);
  if (Meteor.isCordova) {
    document.addEventListener("pause", MonitorInternals.onWindowBlur);
    document.addEventListener("resume", MonitorInternals.onWindowFocus);
  }
  focused = document.hasFocus();
  Deps.autorun(function() {
    if (!isMonitoring()) {
      return;
    }
    if (isIdle()) {
      MonitorInternals.reportIdle(lastActivityTime);
    } else {
      MonitorInternals.reportActive(lastActivityTime);
    }
  });
  wasConnected = Meteor.status().connected;
  return Deps.autorun(function() {
    var connected;
    connected = Meteor.status().connected;
    MonitorInternals.connectionChange(connected, wasConnected);
    wasConnected = connected;
  });
});

export const UserStatus = {
  startMonitor: start,
  stopMonitor: stop,
  pingMonitor: touch,
  isIdle: isIdle,
  isMonitoring: isMonitoring,
  lastActivity: lastActivity
};

Meteor.startup(() => {
	Tracker.autorun(function () {
		if(Meteor.userId() && TimeSync.isSynced()){
			try { // we need this to avoid intempestive error messages
				// https://github.com/mizzao/meteor-user-status/issues/33
				UserStatus.startMonitor({
					threshold: 10000,
					interval: 30000,
					idleOnBlur: false
				});
			}catch(error){
				SimLog.debug(error); //we don't need any log of this unless debugging
			}
		}
		// else {
			//UserStatus.stopMonitor(); //THIS CAUSED THE BIG SIMITLESS LOGO TO APPEAR ONLY AND NOTHING ELSE
		// }
	});
});
