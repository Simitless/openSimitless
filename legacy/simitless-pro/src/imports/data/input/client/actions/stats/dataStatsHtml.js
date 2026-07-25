import { Locale } from '/imports/locales/';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import './dataStatsText.js';
import './dataStatsHtml.html';


Template.dataStatsHtml.helpers({
  cleanHTMLArray: (values)=>{
    return values.map((v)=>{
      return parseOutHTML(v);
    });
  }
});
