
export const RecurrenceConfig = {
  recurrence: [
    { code: "month", name: "recurrence_month" },
    { code: "year", name: "recurrence_year" },
    { code: "week", name: "recurrence_week" },
    { code: "day", name: "recurrence_day" },
  ],
  getRecurrence: function (code) {
    return _.findWhere(this.recurrence, { code: code });
  },
}


if(Meteor.isClient){
  Template.registerHelper("RecurrenceConfig", function(){
    return RecurrenceConfig;
  });
}
