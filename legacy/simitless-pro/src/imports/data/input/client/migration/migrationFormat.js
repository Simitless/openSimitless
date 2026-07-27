import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import moment from '/imports/tools/client/momentWithLocale.js';
import './migrationFormat.html';

const demoDate =  moment('2010-11-29T18:34:25');
const demoDuration = moment.duration('PT30M');

console.log("demo Date", demoDate, demoDuration);

const typicalFormats = {
  date: ['YYYY-MM-DD','YYYYMMDD','L','l','LL','ll','x','X','YYYY/MM/DD', 'DD-MM-YYYY', 'MM-DD-YYYY','DD/MM/YYYY', 'MM/DD/YYYY'],
  datetime:['L','LL','ll','LLL','lll','LLLL','llll','x','X','YYYY/MM/DD hh:mm:ss', 'DD-MM-YYYY hh:mm:ss', 'MM-DD-YYYY h:mm:ss a','DD/MM/YYYY hh:mm:ss', 'MM/DD/YYYY h:mm:ss a','YYYY-MM-DD[T]HH:mm:ss.SSS[Z]'],
}
typicalFormats.event = typicalFormats.datetime;



Template.migrationFormat.helpers({
  typicalFormats: function(){
    return typicalFormats
  },
  demoDate: function(format){
    return demoDate.format(format);
  }
});

Template.migrationFormat.events({
  'click .event_resetFormat': function(event, template){
    stopEvent(event, template, this);
    template.$('#format').val('');
  },
  'click .event_setFormat': function(event, template){
    stopEvent(event, template, this);
    template.$('#format').val(this);
  },
});
