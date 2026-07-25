const os = Npm.require('os');

const Uptime = (function() {
  function Uptime() {}

  Uptime.prototype.system = function(callback) {
    var uptime;
    if (typeof callback !== 'function') {
      callback = (function() {});
    }
    callback(void 0, uptime = os.uptime());
    return uptime;
  };

  Uptime.prototype.process = function(callback) {
    var uptime;
    if (typeof callback !== 'function') {
      callback = (function() {});
    }
    callback(void 0, uptime = process.uptime());
    return uptime;
  };

  return Uptime;

})();


export default Uptime;
