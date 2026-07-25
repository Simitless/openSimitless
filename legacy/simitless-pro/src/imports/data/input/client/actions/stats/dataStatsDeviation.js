import { Locale } from '/imports/locales/';
import './dataStatsDeviation.html';

import { standardDeviation } from '/imports/tools/math/standardDeviation.js';

Template.dataStatsDeviation.onCreated(function(){

  this.sds = standardDeviation(this.data.values, false);
  this.sdp = standardDeviation(this.data.values, true);

});
