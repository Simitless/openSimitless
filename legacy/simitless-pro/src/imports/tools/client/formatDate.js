import { Template } from 'meteor/templating';
import moment from '/imports/tools/client/momentWithLocale.js';

// time formating global helper
export const dateFormats = {
  short: "DD MMMM YYYY",
  long: "dddd DD.MM.YYYY HH:mm"
};

// import { formatDate } from '/imports/tools/client/formatDate.js';
export function formatDate(datetime, format='lll') { //formatDate(datetime, format);
  if(datetime){
    // if format starts with s., this is a stripe number of seconds from EPOCH make it mili-seconds for moment library.
    if(s.startsWith(format, "s#")){
      datetime = datetime*1000;
      format = format.split("#")[1];
    }

    if (moment) {
      if(format == "stamp"){
        return moment(datetime).fromNow();
      }else if(format =="ISO"){
        return moment(datetime).toISOString();
      }else{
        // can use other formats like 'lll' too
        return moment(datetime).format(dateFormats[format] || format);
      }
    } else {
      return datetime;
    }
  }else return "";
}


Template.registerHelper("formatDate", function (datetime, format) {
    return formatDate(datetime, format);
});
