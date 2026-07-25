import CPU from './cpu.js';
import LoadAvg from './load_avg.js';
import Memory from './memory.js';
import Uptime from './uptime.js';
import Versions from './versions.js';


const ServerStats = (function() {
  function ServerStats() {
    this._cpu = new CPU();
    this._memory = new Memory();
    this._versions = new Versions();
    this._uptime = new Uptime();
    this._loadAvg = new LoadAvg();
  }

  ServerStats.prototype.stats = function(callback) {
    var stats;
    return stats = {
      loadAvg: this._loadAvg.load(),
      cpu: this._cpu.utilization(),
      memory: {
        system: this._memory.system(),
        process: this._memory.process(),
        heap: this._memory.heap()
      },
      uptime: {
        system: this._uptime.system(),
        process: this._uptime.process()
      },
      versions: this._versions.versions(),
      host: Meteor.absoluteUrl()
    };
  };

  ServerStats.prototype.destroy = function() {
    return this._cpu.destroy();
  };

  return ServerStats;
})();

export default ServerStats;
