import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { GraphConfig } from '/imports/data/graph/graphConfig.js';
import { Types } from '/imports/database/collections/types.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './graphEditVisual.html';
import '/imports/style/imageEffects.css';
import '/imports/style/squareButtons.css';

//console.log("LOAD graphEditVisual.js");

function isTypeAvailable(graphType, graph, series){
  if(graph && graph.typeId){
    const seriesFetched = (_.isArray(series))? series: series.fetch();
    if(graph.columns){
      //add default fields such as on, by, mod, modby, displ, etc...
      SimLog.findIn(graph.columns);
      const subTypes = _.union(Types.find({_id: {$in: graph.columns}}).fetch(), SystemFields.getMetaTypesIn(graph.columns));
      const subTypesAs = _.uniq(subTypes.map((st)=>{return st.as;}));
      for(let i=0; i < graphType.series.length; i++){
        // check if the data available allows buiding this type
        if(_.intersection(graphType.series[i].dataTypes, subTypesAs).length <= 0){
          console.log(graphType.code, "is not available because there is no data available from filtering data.");
          return false;
        }

        //do additional checks if there is series
        for(let j=0; j < seriesFetched.length; j++){
          const seriesType = seriesFetched[j].src[graphType.series[i].code];
          if(seriesType){
            const metaType = SystemFields.getMetaType(seriesType);
            if(metaType){
              if(!(metaType && metaType.as && !!~graphType.series[i].dataTypes.indexOf(metaType.as))){
                console.log(graphType.code, "is not available because the series' definition does not match the selected metaType.");
                return false; // the definition does not match the selected type
              }
            }else{
              const seriesTypeDef = Types.findOne(seriesType);
              if(!(seriesTypeDef && seriesTypeDef.as && !!~graphType.series[i].dataTypes.indexOf(seriesTypeDef.as))){
                console.log(graphType.code, "is not available because the series' definition does not match the selected type.");
                return false; // the definition does not match the selected type
              }
            }
          }else{
            console.log(graphType.code, "is not available because the series does not have the same definition name.");
            return false; //the series does not have this definition name
          }
        }
      }
      return true;
    }
  }
  console.log(graphType.code, "is not available because the graph main data type is not defined.");
  return false;
}


Template.graphEditVisual.helpers({
  graphsWithAvailability(graph, series){
    return GraphConfig.graphTypes.map((graphType)=>{
      return _.extend(_.clone(graphType), {available: isTypeAvailable(graphType, graph, series)});
    });
  },
  checkHasAvailableGraphs(graphsWithAvail){
    const graphs = _.filter(graphsWithAvail, function(graph){
      return !!graph.available;
    });
    return graphs && graphs.length <= 0;
  }
});

Template.graphEditVisual.events({
  'click .event_alreadySelected': function (event, template) {
    stopEvent(event, template, this);
    Router.go("/a/"+template.data.app.urlid+"/graph/"+template.data.graph._id+"/edit/series");
  },
});

Template.graphEditVisualSelect.events({
  'click .event_changeGraphType': function (event, template) {
    stopEvent(event, template, this);
    if (template.data.graphType.code && template.data.graphType != template.data.graphType.code) {
      const vars = ["graphType", "specificOptions"];
      const vals = [template.data.graphType.code, GraphConfig.getGraphType(template.data.graphType.code).options];
      //TODO add axes
      Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, vars, vals, (error)=>{
        processError(error,93);
        if(!error){
          Router.go("/a/"+template.data.app.urlid+"/graph/"+template.data.graph._id+"/edit/series");
        }
      });
    }
  },
});
