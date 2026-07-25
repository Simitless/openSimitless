const os = Npm.require('os');

const Versions = (function() {
  function Versions() {}

  Versions.prototype.versions = function(callback) {
    if (typeof callback !== 'function') {
      callback = (function() {});
    }
    callback(void 0, process.versions);
    return process.versions;
  };

  return Versions;
})();

export default Versions;
