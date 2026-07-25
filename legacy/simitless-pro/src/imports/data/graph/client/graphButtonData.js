import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Graphs } from '/imports/database/collections/graphs.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { deactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './graphButtonData.html';

//console.log("LOAD graphButtonData.js");

Template.graphDataButton.helpers({
  graphsOfType: function(){
    return Graphs.find({typeId: this.type._id});
  }
});

Template.graphDataButton.events({
  "click .event_newGraphFromData": function(event, template){
    stopEvent(event, template, this);

    const button = template.$(".event_newGraphFromData");
    const prevButtonContent = deactivatebutton(button);

    // console.log("CREATE GRAPH", _.clone(template.data.search));
    const graph = _.extend({}, _.omit(template.data.search, "update", "embedded", "selectMode", "_id"), {
      typeId: template.data.type._id,
      appId: template.data.type.appId,
      orgId: template.data.type.orgId,
    });

    if(template.data.parent) graph.parentId = template.data.parent._id;
    if(graph.text) graph.lang = Locale.getLanguage();

    Meteor.callWithLock("createGraph", graph, (error,result) => {
        if(!processError(error,75)){
          Router.go("/a/"+ template.data.app.urlid +"/graph/"+result+"/edit");
        }
      }
    );
  },
});
