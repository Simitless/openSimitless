import { Locale } from '/imports/locales/';
import './dataStatsRange.html';


Template.dataStatsRange.onCreated(function(){

  findMinNotBlankValue: for (let i = 0; i < this.data.values.length; i++) {
    const value = this.data.values[i];
    if(!s.isBlank(value)){
      this.min = value;
      break findMinNotBlankValue;
    }
  }
  this.max = this.data.values[this.data.values.length - 1];
  this.spread = this.max - this.min;
});
