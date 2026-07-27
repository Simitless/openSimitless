const os = Npm.require('os');

const Memory = (function() {
  function Memory() {}

  Memory.prototype.system = function(callback) {
    var free, sysmem, total;
    if (typeof callback !== 'function') {
      callback = (function() {});
    }
    total = os.totalmem();
    free = os.freemem();
    callback(void 0, sysmem = (total - free) / total);
    return sysmem;
  };

  Memory.prototype.process = function(callback) {
    var processmem, total, used;
    if (typeof callback !== 'function') {
      callback = (function() {});
    }
    total = os.totalmem();
    used = process.memoryUsage().rss;
    callback(void 0, processmem = used / total);
    return processmem;
  };

  Memory.prototype.heap = function(callback) {
    var heapmem, mem;
    if (typeof callback !== 'function') {
      callback = (function() {});
    }
    mem = process.memoryUsage();
    callback(void 0, heapmem = mem.heapUsed / mem.heapTotal);
    return heapmem;
  };

  return Memory;

})();

export default Memory;
