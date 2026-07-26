import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("graph.list", function(appUrlId, skip, limit){
	SimLog.publish(this, {appUrlId, skip, limit});
	check(appUrlId, String);
	check(skip, Match.Maybe(Match.Integer));
	check(limit, Match.Maybe(Match.Integer));
	try{

		const app = Applications.findFromUrlId(appUrlId,{fields: {_id: 1, urlid: 1}});

		SystemRoles.checkHasRight('view', 'dash', app._id, this.userId, 263);

		const settings = {sort: [["on",-1]], fields: {dataCache: 0}};
		if(skip) settings.skip = skip;
		if(limit) settings.limit = limit;

		return Graphs.find({appId: app._id}, settings);
	}catch(error){
		SimLog.catch(error);
		this.ready();
	}
});

Meteor.publishComposite("graph.details", function(graphId){
	SimLog.publish(this, {graphId});
	try{
		check(graphId, Match.DocumentId);
    var graphObject = Graphs.findOne({_id: graphId}, {fields: {appId: 1}});

    if(graphObject){
  		SystemRoles.checkHasRight('view', 'dash', graphObject.appId, this.userId, 264);
			return {
		    find: function() {
					check(arguments, [Match.Any]);
					SimLog.publishComposite(this ,"graph.details-graph", graphId);
		      return Graphs.find({_id: graphId});
		    },
				children: [
					{
						find: function(graph) {
							check(graph, Match.ObjectIncluding({_id: Match.DocumentId}));
							SimLog.publishComposite(this ,"graph.details-graphseries", graph._id);
							return GraphSeries.find({graphId: graph._id});
						},
						children: [
							{
								find: function(graphserie) {
									check(graphserie, Match.ObjectIncluding({_id: Match.DocumentId}));
									SimLog.publishComposite(this ,"graph.details-type", graphserie._id);
									SimLog.findIn(_.values(graphserie.src));
									return Types.find({_id: {$in: _.values(graphserie.src)}});
								},
							},
						]
					},
				]
			}
    }else{
      this.ready();
    }
	}catch(error){
		SimLog.catch(error);
		this.ready();
	}
});
