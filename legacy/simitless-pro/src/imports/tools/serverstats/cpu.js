const os = Npm.require('os');

const CPU = (function() {
    CPU._maxInterval = 61;

    function CPU() {
      this._intervals = [
        {
          label: "1s",
          interval: 1
        }, {
          label: "5s",
          interval: 5
        }, {
          label: "15s",
          interval: 15
        }, {
          label: "1m",
          interval: 60
        }
      ];
      this._samples = [];
      this._intervalId = Meteor.setInterval((function(_this) {
        return function() {
          if (_this._samples.length >= _this._maxInterval) {
            _this._samples.unshift();
          }
          return _this._samples.push(os.cpus());
        };
      })(this), 1000);
    }

    CPU.prototype.utilization = function(callback) {
      var interval, utilizationData, _i, _len, _ref;
      if (typeof callback !== 'function') {
        callback = (function() {});
      }
      utilizationData = {};
      _ref = this._intervals;
      for (_i = 0, _len = _ref.length; _i < _len; _i++) {
        interval = _ref[_i];
        utilizationData[interval.label] = this._intervalUtilization(interval.interval);
      }
      callback(void 0, utilizationData);
      return utilizationData;
    };

    CPU.prototype._intervalUtilization = function(interval) {
      var diffs, endVal, startVal, _i, _ref, _results;
      if (this._samples.length <= interval) {
        return void 0;
      }
      startVal = this._samples.slice(-1 - interval)[0];
      endVal = this._samples.slice(-1)[0];
      diffs = (function() {
        _results = [];
        for (var _i = 0, _ref = startVal.length; 0 <= _ref ? _i < _ref : _i > _ref; 0 <= _ref ? _i++ : _i--){ _results.push(_i); }
        return _results;
      }).apply(this).map((function(_this) {
        return function(i) {
          return _this._calcIntervalUtilization(startVal[i], endVal[i]);
        };
      })(this));
      return diffs;
    };

    CPU.prototype._calcIntervalUtilization = function(startVal, endVal) {
      var busy, idle, t0, t1;
      t0 = startVal.times;
      t1 = endVal.times;
      busy = this._sumBusy(t1) - this._sumBusy(t0);
      idle = this._sumIdle(t1) - this._sumIdle(t0);
      return busy / (idle + busy);
    };

    CPU.prototype._sumBusy = function(times) {
      var name, time;
      return ((function() {
        var _results;
        _results = [];
        for (name in times) {
          time = times[name];
          if (name !== 'idle') {
            _results.push(time);
          }
        }
        return _results;
      })()).reduce(function(a, b) {
        return a + b;
      });
    };

    CPU.prototype._sumIdle = function(times) {
      return times.idle;
    };

    CPU.prototype.destroy = function() {
      return Meteor.clearInterval(this._intervalId);
    };

    return CPU;
  })();

  export default CPU;
