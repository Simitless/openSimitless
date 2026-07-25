const os = Npm.require('os');

const LoadAvg = (function() {
  function LoadAvg() {}

  LoadAvg.prototype.load = function(callback) {
    if (typeof callback !== 'function') {
      callback = (function() {});
    }
    const loadArray = os.loadavg();
    const loadAvgData = {
      "1m": loadArray[0],
      "5m": loadArray[1],
      "15m": loadArray[2]
    };
    callback(void 0, loadAvgData);
    return loadAvgData;
  };

  return LoadAvg;
})();

export default LoadAvg;