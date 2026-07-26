import { Template } from 'meteor/templating';
Locale.addSource('stats');
import './dataStats.html';
import '/imports/tools/client/templateImport/';

const templates = {
  text:                'dataStatsText',
  html:                'dataStatsHtml',
  average:             'dataStatsAverage',
  range:               'dataStatsRange',
  deviation:           'dataStatsDeviation',
  distrib:             'dataStatsDistribution',
  domainDistrib:       'dataStatsDomainDistribution',
  gps:                 'dataStatsGPS',
  color:               'dataStatsColor',
  date:                'dataStatsDate',
  duration:            'dataStatsDuration',
  timeDistrib:         'dataStatsTimeDistribution',
  file:                'dataStatsFile',
  array:               'dataStatsArray',
};

Template.dataStats.helpers({
  templates,
  sortedValues: (values)=>{
    return {
      values: values.map((v)=>{ return !s.isBlank(v) && v.toString() || null;}).sort(s.naturalCmp),
      templates
    }
  }
});
