import './estimator.html';


Template.estimator.events({
  'submit .event_estimate': function(event, template){
    stopEvent(event, template, this);
    template.data.estimate.set({
      numTables: Number.parseInt(event.target.numTables.value),
      numColumns: Number.parseInt(event.target.numColumns.value),
      numRecords: Number.parseInt(event.target.numRecords.value),
      fileSize: Number.parseFloat(event.target.fileSize.value),
      numFiles: Number.parseInt(event.target.numFiles.value),
      numUsers: Number.parseInt(event.target.numUsers.value),
      expUsers: Number.parseInt(event.target.numUsers.value)*2
    });
    template.data.close();
  }
});
