import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Types } from '/imports/database/collections/types.js';
import { Graphs, GraphSeries } from '/imports/database/collections/graphs.js';
import { Dashboards } from '/imports/database/collections/dashboards.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("dash.list", function(appId, skip, limit, sort){
	SimLog.publish(this, {appId, skip, limit, sort});
	check(appId, Match.DocumentId);
	check(skip, Match.Maybe(Match.Integer));
	check(limit, Match.Maybe(Match.Integer));
	check(sort, Match.Maybe([[Match.OneOf(String, 1, -1)]]));
	try{
		SystemRoles.checkHasRight('view', 'dash', appId, this.userId, 260);

		let settings = {};
		settings.sort = FilterTools.ensureSort(sort);
		if(skip) settings.skip = skip;
		if(limit) settings.limit = limit;

		return Dashboards.find({appId: appId}, settings);
	}catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});


Meteor.publishComposite("dash.details", function(dashId){
	SimLog.publish(this, {dashId});
	try{
		check(dashId, Match.DocumentId);
    var dashObject = Dashboards.findOne({_id: dashId});

    if(dashObject){
  		SystemRoles.checkHasRight('view', 'dash', dashObject.appId, this.userId, 261);
			return {
		    find: function() {
					SimLog.publishComposite(this ,"dash.details-dash", dashId);
		      return Dashboards.find({_id: dashId});
		    },
				children: [
					{
						find: function(dash) {
							check(dash, Match.ObjectIncluding({_id: Match.DocumentId}));
							SimLog.publishComposite(this ,"dash.details-graph", dash._id);
							SimLog.findIn(dash.graphs);
				      return Graphs.find({_id: {$in: dash.graphs}});
				    },
						children: [
							{
								find: function(graph) {
									check(graph, Match.ObjectIncluding({_id: Match.DocumentId}));
									SimLog.publishComposite(this ,"dash.details-graphseries", graph._id);
									return GraphSeries.find({graphId: graph._id});
								},
								children: [
									{
										find: function(graphserie) {
											check(graphserie, Match.ObjectIncluding({_id: Match.DocumentId}));
											SimLog.publishComposite(this ,"dash.details-type", graphserie._id);
											SimLog.findIn(_.values(graphserie.src));
											return Types.find({_id: {$in: _.values(graphserie.src)}});
										},
									},
								],
							},
						],
					},
				]
			}
    }else{
      this.ready();
    }
	}catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
