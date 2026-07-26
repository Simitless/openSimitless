import { Meteor } from 'meteor/meteor';
import { SystemFields } from '/imports/tools/systemfields.js';

const numberFields = SystemFields.getFieldTypesStoredAs('number');
const dateFields = SystemFields.getFieldTypesStoredAs('date');
const textFields = SystemFields.getFieldTypesStoredAs(['string', 'id', 'boolean', 'date', 'datetime', 'event']);

//console.log("LOAD graphConfig.js");

export const GraphConfig = {  //import { GraphConfig } from '/imports/data/graph/graphConfig.js';
  graphTypes: [ //GraphConfig.graphTypes
		{
			code: 'lineNumbers',
			name: 'graph_type_lineNumbers',
			icon: `//${Meteor.settings.public.servers.assets}/img/graphs/lineChart.png`,
			template: 'lineNumbersOptTmp',
			min: 1, max: 10,
			series: [
				{   code: 'x',  dataTypes: numberFields },
				{   code: 'y',  dataTypes: numberFields }
			],
			options: {
				//clearHighlights: false,
				clipEdge: false,
				clipRadius: 20,
				clipVoronoi: true,
				useVoronoi: true,
				showVoronoi: false,
				interactive: true,
				isArea: false,
				legendPosition: 'top',
				useInteractiveGuideline: true,
				showLabels: false,
				showXAxis: true,
				showYAxis: true,
				useColors: false
			}
		},
		{
			code: 'lineDate',
			name: 'graph_type_lineDate',
			icon: `//${Meteor.settings.public.servers.assets}/img/graphs/lineChart.png`,
			template: 'lineNumbersOptTmp',
			min: 1, max: 10,
			series: [
				{   code: 'x',  dataTypes: dateFields   },
				{   code: 'y',  dataTypes: numberFields }
			],
			options: {
				//clearHighlights: false,
				clipEdge: false,
				clipRadius: 20,
				clipVoronoi: true,
				useVoronoi: true,
				showVoronoi: false,
				interactive: true,
				isArea: false,
				legendPosition: 'top',
				useInteractiveGuideline: true,
				showLabels: false,
				showXAxis: true,
				showYAxis: true,
				useColors: false
			}
		},
		{
			code: 'discreteBar',
			name: 'graph_type_discreteBar',
			icon: `//${Meteor.settings.public.servers.assets}/img/graphs/discreteBarChart.png`,
			template: 'discreteBarOptTmp',
			min: 1, max: 1,
			series: [
				{   code: 'label',  dataTypes: textFields   },
				{   code: 'value',  dataTypes: numberFields }
			],
			options: {
				// rotateLabels: 0,
				showValues: false,
				staggerLabels: false,
				wrapLabels: false,
				showXAxis: true,
				showYAxis: true,
				useColors: false
			}
		},
		{
			code: 'multiBarNumbers',
			name: 'graph_type_multiBarNumbers',
			icon: `//${Meteor.settings.public.servers.assets}/img/graphs/multiBarChart.png`,
			template: 'multiBarNumbersOptTmp',
			min: 1, max: 10,
			series: [
				{   code: 'x',  dataTypes: numberFields },
				{   code: 'y',  dataTypes: numberFields }
			],
			options: {
				clipEdge: false,
				groupSpacing: 0.1,
				showControls: true,
				stacked: false,
				staggerLabels: false,
				useInteractiveGuideline: false,
				// rotateLabels: 0,
				showXAxis: true,
				showYAxis: true,
				useColors: false
			}
		},
		{
			code: 'multiBarDate',
			name: 'graph_type_multiBarDate',
			icon: `//${Meteor.settings.public.servers.assets}/img/graphs/multiBarChart.png`,
			template: 'multiBarNumbersOptTmp',
			min: 1, max: 10,
			series: [
				{   code: 'x',  dataTypes: dateFields   },
				{   code: 'y',  dataTypes: numberFields }
			],
			options: {
				clipEdge: false,
				groupSpacing: 0.1,
				showControls: true,
				stacked: false,
				staggerLabels: false,
				useInteractiveGuideline: false,
				// rotateLabels: 0,
				showXAxis: true,
				showYAxis: true,
				useColors: false
			}
		},
		{
			code: 'pie',
			name: 'graph_type_pie',
			icon: `//${Meteor.settings.public.servers.assets}/img/graphs/pieChart.png`,
			template: 'pieOptTmp',
			min: 1, max: 1,
			series: [
				{   code: 'label',  dataTypes: textFields   },
				{   code: 'value',  dataTypes: numberFields }
			],
			options: {
				//arcsRadius: { inner: 0.5, outer: 1 },
				cornerRadius: false, //donut only
				donut: false,
				donutRatio: 0.5, //donut only
				growOnHover: true,
				labelType: 'key',
				labelsOutside: true,
				title: '', //donut only
				showLabels: true,
			}
		},
	],
	generalGraphOptions: {
		margin: { top: 50, left: 100, right: 100, bottom: 90 },
		duration: 250, showLegend: true, width: 1140,	height: 840, aspectX: 4, aspectY: 3
	},
	getGraphType: function (fieldCode) {
		return _.findWhere(this.graphTypes, { code: fieldCode });
	},
};


if(Meteor.isClient){
  Template.registerHelper('GraphConfig', function(){
    return GraphConfig;
  });
}
