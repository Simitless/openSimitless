import { Locale } from '/imports/locales/';
import './dataStatsArray.html';



Template.dataStatsArray.helpers({
  getSortedArrayLengthsValues: (app, type, values, templates)=>{
    return {
      app, type, templates,
      values: values.map(a => (a && a.length || 0)).sort(s.naturalCmp)
    }
  },
  getFlattenedSortedArrayValues: (app, type, values, templates)=>{
    return {
      app, type, templates,
      values: _.flatten(values).sort(s.naturalCmp)
    }
  }
});
