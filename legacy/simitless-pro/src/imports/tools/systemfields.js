import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import throwError from '/imports/tools/throwError.js';

//console.log("LOAD systemfields.js");

export const SystemFields = {  // import { SystemFields } from '/imports/tools/systemfields.js';
	inputCategories: ['multi', 'text', 'numeric', 'personal', 'multimedia', 'category', 'datetime', 'structure', 'files', 'identifier', 'binary', 'geographical', 'single'], //'status',
	storeAsTypes: ['string', 'id', 'html', 'boolean', 'number', 'date', 'datetime', 'event', 'file', 'position', 'array.string', 'array.id', 'array.html', 'array.boolean', 'array.number', 'array.date', 'array.datetime', 'array.event', 'array.file', 'array.position'],
	statsTypes: ['text', 'html', 'average', 'range', 'deviation', 'distrib', 'domainDistrib', 'gps', 'color', 'date', 'duration', 'timeDistrib', 'file', 'array'],
	fields: [

    // { code: 'radiobuttons',
    //   name: 'Radio Buttons',
    //   type: 'select',
    //   fa_icon: 'far fa-dot-circle'
    // },
    { code: 'text',
    	type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['text'],
			categories: ['text'],
    	template: 'inputs',
    	fa_icon: 'fas fa-minus',
    	sort: ['A-Z', 'Z-A'],  //1, -1

    	filter_default_num: 1,
    	filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
    },
		{ code: 'email',
    	type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['domainDistrib'],
			categories: ['personal'],
    	template: 'inputs',
    	fa_icon: 'far fa-at',
    	sort: ['A-Z', 'Z-A'],  //1, -1
    	filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
    },
		{ code: 'url',
    	type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['domainDistrib'],
			categories: ['text', 'personal', 'multimedia'],
    	template: 'inputs',
    	fa_icon: 'fas fa-external-link',
    	sort: ['A-Z', 'Z-A'],  //1, -1
    	filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
    },
		{	code: 'tel',
			type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			categories: ['personal'],
			template: 'inputs',
			fa_icon: 'fas fa-phone',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
		},
		{ code: 'textblock',
			type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			wide: 10,
			bulkEditable: true,
			statsAble: ['text'],
			categories: ['text'],
			template: 'inputs',
			fa_icon: 'far fa-align-justify',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
		},
		{ code: 'richtext',
			type: 'input',
			storeAs: 'html',
			isArray: false,
			importable: true,
			showInitSettings: true,
			wide: 12,
			bulkEditable: true,
			statsAble: ['html'],
			categories: ['text'],
			template: 'inputs',
			fa_icon: 'far fa-align-center',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
		},
		{ code: 'webcontent',
			type: 'input',
			storeAs: 'html',
			isArray: false,
			importable: true,
			showInitSettings: true,
			wide: 12,
			bulkEditable: true,
			statsAble: ['html'],
			categories: ['text'],
			template: 'inputs',
			fa_icon: 'fas fa-desktop',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			]
		},
    // { code: 'button',
    //   name: 'Buttons',
    //   type: 'input',
    //   fa_icon: 'fas fa-square'
    // },

		{ code: 'latlng',
    	type: 'input',
			storeAs: 'position',
			isArray: false,
			isObject: true,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			// statsAble: ['gps'],
			categories: ['geographical'],
    	template: 'inputs',
    	fa_icon: 'far fa-map-marker-alt',
    	sort: ['SW-NE', 'NE-SW'], // TODO
    	filter_default_num: 1,
    	filter: [
				// { operator: 'geo_near', fa_icon: 'fas fa-street-view', mongo_op: '$near' },
				{ operator: 'geo_within', fa_icon: 'fas fa-area-chart fa-rotate-180', mongo_op: '$geoWithin' },
    	],
			toDisplayValue: function(value){
				if(_.isObject(value) && value.coordinates){
					return `${value.coordinates[1]} ${value.coordinates[0]}`;
				}else return '';
			}
    },
		{ code: 'latlngmap',
    	type: 'input',
			storeAs: 'position',
			isArray: false,
			isObject: true,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			// statsAble: ['gps'],
			categories: ['geographical'],
    	template: 'inputs',
    	fa_icon: 'far fa-map-marked',
    	sort: ['SW-NE', 'NE-SW'], // TODO
			wide: 10,
    	filter_default_num: 1,
    	filter: [
				// { operator: 'geo_near', fa_icon: 'fas fa-street-view', mongo_op: '$near' },
				{ operator: 'geo_within', fa_icon: 'fas fa-area-chart fa-rotate-180', mongo_op: '$geoWithin' },
    	],
			toDisplayValue: function(value){
				if(_.isObject(value) && value.coordinates){
					return `${value.coordinates[1]} ${value.coordinates[0]}`;
				}else return '';
			}
    },

    { code: 'color',
    	type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			// statsAble: ['color'],
			categories: ['multimedia', 'status'],
    	template: 'inputs',
    	fa_icon: 'fal fa-palette',
    	sort: ['#000-#FFF', '#FFF-#000'],
    	filter_default_num: 1,
    	filter: [
        { operator: 'equal', 			char_icon: '=', mongo_op: '$eq', default: true },
        { operator: 'not_equal', 	char_icon: '≠', mongo_op: '$ne' },
    	],
			color: (type, value)=>{
				return value;
			}
    },
		{	code: 'parcel',
			type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			categories: ['identifier', 'geographical'],
			template: 'inputs',
			fa_icon: 'fas fa-box',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			]
		},
		{	code: 'password',
			type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			categories: ['text', 'personal'],
			template: 'inputs',
			fa_icon: 'fas fa-eye-slash',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			]
		},
		{ code: 'checkbox',
			type: 'input',
			storeAs: 'boolean',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['distrib'],
			categories: ['binary'],
			template: 'inputs',
			fa_icon: 'far fa-check-square',
			defVal: false,
			opts: {theme: 'dark', valTrue: 'Yes', valFalse: 'No'},
			sort: ['true-false', 'false-true'],
			filter_default_num: 1,
			filter: [
				{ operator: 'equal', 			char_icon: '=', mongo_op: '$eq' },
				{ operator: 'not_equal', 	char_icon: '≠', mongo_op: '$ne' },
			]
		},
		{ code: 'checkicon',
			type: 'input',
			storeAs: 'boolean',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['distrib'],
			categories: ['binary'],
			template: 'inputs',
			fa_icon: 'fas fa-check-square',
			defVal: false,
			opts: {theme: 'dark', valTrue: 'Yes', valFalse: 'No'},
			sort: ['true-false', 'false-true'],
			filter_default_num: 1,
			filter: [
				{ operator: 'equal', 			char_icon: '=', mongo_op: '$eq' },
				{ operator: 'not_equal', 	char_icon: '≠', mongo_op: '$ne' },
			]
		},
		{ code: 'toggle',
			type: 'input',
			storeAs: 'boolean',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['distrib'],
			categories: ['binary'],
			template: 'inputs',
			fa_icon: 'fal fa-toggle-on fa-rotate-180',
			defVal: false,
			opts: {visual: 'onoff', valTrue: 'Enabled', valFalse: 'Disabled'},
			sort: ['true-false', 'false-true'],
			filter_default_num: 1,
			filter: [
				{ operator: 'equal', char_icon: '=', mongo_op: '$eq' },
				{ operator: 'not_equal', char_icon: '≠', mongo_op: '$ne' },
			]
		},
    { code: 'number',
    	type: 'input',
			storeAs: 'number',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['average', 'range', 'deviation', 'distrib'],
			categories: ['numeric'],
    	template: 'inputs',
    	fa_icon: 'fal fa-calculator',
			opts: {step: 0.01, valMax: Number.MAX_SAFE_INTEGER, valMin: Number.MIN_SAFE_INTEGER},
			precision: 0.01,
    	sort: ['1-9', '9-1'],
    	filter_default_num: 2,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
    },
    { code: 'slider',
    	type: 'input',
			storeAs: 'number',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['average', 'range', 'deviation', 'distrib'],
			categories: ['numeric'],
    	template: 'inputs',
    	fa_icon: 'fal fa-sliders-h-square',
			defVal: 0,
			opts: {min: 0, max: 10},
			precision: 1,
    	sort: ['1-9', '9-1'],
    	filter_default_num: 2,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
    },
		{ code: 'money',
    	type: 'input',
			storeAs: 'number',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['average', 'range', 'deviation', 'distrib'],
			categories: ['numeric'],
    	template: 'inputs',
    	fa_icon: 'fal fa-money-bill-alt',
			precision: 0.01,
			defaultSettings: {
				unit: '€',
			},
    	sort: ['1-9', '9-1'],
    	filter_default_num: 1,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
    },
		{ code: 'order',
    	type: 'input',
			storeAs: 'number',
			isArray: false,
			importable: false,
			showInitSettings: true,
			bulkEditable: false,
			statsAble: ['range'],
			categories: ['numeric', 'status'],
    	template: 'inputs',
    	fa_icon: 'fas fa-sort-numeric-down',
			precision: 1,
    	sort: ['1-9', '9-1'],
    	filter_default_num: 2,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
			newFieldInit: function(parentType, newId){
				// for each parent data or each main data if no parenttype
				(
					(parentType && parentType.prts && parentType.prts.length > 0)?
						DataManager.getCollection(parentType.prts[parentType.prts.length-1]).find({typeId:  parentType.prts[parentType.prts.length-1]}, {fields: {_id: 1, sub:1}})
						: [{_id: {$exists: false}}]
					).forEach((parentData)=>{
						const countUpdateQuery = {typeId: parentType._id, appId: parentType.appId, prts: parentData._id};

						if(parentData.sub){
							SimLog.findIn(parentData.sub);
							countUpdateQuery._id = {$in: parentData.sub};
						}
						const dataCollection = DataManager.getCollection(parentType._id);
						dataCollection.find(countUpdateQuery, {sort: {'mod': 1}}).forEach(function(dataObject, index){
							dataCollection.update({_id: dataObject._id},{$set: {[newId]: index+1}});
						});
					});
			}
    },
		{ code: 'identicode',
			type: 'input',
			storeAs: 'number',
			isArray: false,
			importable: true,
			showInitSettings: true,
			statsAble: ['range'],
			categories: ['numeric', 'identifier', 'status'],
			template: 'inputs',
			fa_icon: 'fas fa-barcode',
			precision: 1,
			sort: ['1-9', '9-1'],
			filter_default_num: 2,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
				{ operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
				{ operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
				{ operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
			],
			newFieldInit: function(parentType, newId){
				// for each parent data or each main data if no parenttype
				(
					(parentType && parentType.prts && parentType.prts.length > 0)?
						DataManager.getCollection(parentType.prts[parentType.prts.length-1]).find({typeId: parentType.prts[parentType.prts.length-1]}, {fields: {_id: 1, sub:1}})
						: [{_id: {$exists: false}}]
					).forEach((parentData)=>{
						const countUpdateQuery = {typeId: parentType._id, appId: parentType.appId, prts: parentData._id};

						if(parentData.sub){
							SimLog.findIn(parentData.sub);
							countUpdateQuery._id = {$in: parentData.sub};
						}

						const dataCollection = DataManager.getCollection(parentType._id);
						dataCollection.find(countUpdateQuery, {sort: {'mod': 1}}).forEach(function(dataObject, index){
							dataCollection.update({_id: dataObject._id},{$set: {[newId]: index+1}});
						});
					});
			}
		},
		{ code: 'identitext',
			type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			statsAble: ['range'],
			categories: ['text', 'identifier', 'status'],
			template: 'inputs',
			fa_icon: 'fas fa-barcode fa-rotate-180',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			],
			newFieldInit: function(parentType, newId){
				// for each parent data or each main data if no parenttype
				(
					(parentType && parentType.prts && parentType.prts.length > 0)?
						DataManager.getCollection(parentType.prts[parentType.prts.length-1]).find({typeId: parentType.prts[parentType.prts.length-1]}, {fields: {_id: 1, sub:1}})
						: [{_id: {$exists: false}}]
					).forEach((parentData)=>{
						const countUpdateQuery = {typeId: parentType._id, appId: parentType.appId, prts: parentData._id};

						if(parentData.sub){
							SimLog.findIn(parentData.sub);
							countUpdateQuery._id = {$in: parentData.sub};
						}

						const dataCollection = DataManager.getCollection(parentType._id);
						dataCollection.find(countUpdateQuery, {sort: {'mod': 1}}).forEach(function(dataObject, index){
							dataCollection.update({_id: dataObject._id},{$set: {[newId]: ''+(index+1)}});
						});
					});
			}
		},


    // { code: 'postal',
    //   name: 'Post Address',
    //   type: 'input',
    //   fa_icon: 'far fa-envelope'
    // },
    { code: 'date',
    	type: 'input',
			storeAs: 'date',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['date'],
			categories: ['datetime'],
    	template: 'inputs',
    	fa_icon: 'fal fa-calendar-times',
    	sort: ['old-new', 'new-old'],
    	filter_default_num: 2,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
			defValueInit: async function(value){
				const moment = Meteor.isClient? (await import('/imports/tools/client/momentWithLocale.js')).default : (await import('moment')).default;
				if(value=='today'){
					return moment().format('YYYY-MM-DD');
				}else if(value=='yesterday'){
					return moment().subtract(1,'d').format('YYYY-MM-DD');
				}else if(value=='tomorrow'){
					return moment().add(1,'d').format('YYYY-MM-DD');
				}else{
					return value;
				}
			}
    },
		{ code: 'datetime',
    	type: 'input',
			storeAs: 'datetime',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['date', 'timeDistrib'],
			categories: ['datetime'],
    	template: 'inputs',
			fa_icon: 'fal fa-calendar-plus',
    	sort: ['old-new', 'new-old'],
    	filter_default_num: 2,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
			defValueInit: async function(value){
				const moment = Meteor.isClient? (await import('/imports/tools/client/momentWithLocale.js')).default : (await import('moment')).default;
				if(value=='today'){
					return (new Date()).toISOString();
				}else if(value=='yesterday'){
					return moment().subtract(1,'d').toISOString();
				}else if(value=='tomorrow'){
					return moment().add(1,'d').toISOString();
				}else{
					return value;
				}
			}
    },
		{ code: 'time',
    	type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: false,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['timeDistrib'],
			converters: {  // check that value is within the available hour values
				to: async function(){
					const timeRegexp = /^([0-9]|0[0-9]|1[0-9]|2[0-3])(:)?[0-5][0-9]((:)?[0-9][0-9](\.[0-9][0-9][0-9])?)?$/;
					return function(val){
						return (timeRegexp.test(val) && val) || null;
					}
				},
			},
			categories: ['datetime'],
    	template: 'inputs',
    	fa_icon: 'far fa-clock',
    	sort: ['old-new', 'new-old'],
    	filter_default_num: 1,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
    },
		{ code: 'startend',
    	type: 'input',
			storeAs: 'event',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			// statsAble: ['date', 'duration', 'timeDistrib'],
			categories: ['datetime'],
    	template: 'inputs',
			fa_icon: 'fal fa-calendar-check',
			defVal: 'today',
    	sort: ['old-new', 'new-old'],
    	filter_default_num: 2,
			filter: [
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: 'event_$gte' }, // event_ -> gtx .end
				{ operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: 'event_$lte' }, // event_ -> ltx .start
        { operator: 'equal', 									char_icon: '=', 	mongo_op: 'event_$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: 'event_$ne' },
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: 'event_$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: 'event_$lt' },
    	],
			defValueInit: async function(value){
				const moment = Meteor.isClient? (await import('/imports/tools/client/momentWithLocale.js')).default : (await import('moment')).default;
				const now = moment().minute(Math.round(moment().minute()/15)*15).startOf('minute');
				if(value=='today'){
					return now.toISOString()+'/PT30M';
				}else if(value=='yesterday'){
					return now.subtract(1,'d').toISOString()+'/PT30M';
				}else if(value=='tomorrow'){
					return now.add(1,'d').toISOString()+'/PT30M';
				}else{
					return value;
				}
			}
    },
		{ code: 'duration',
    	type: 'input',
			storeAs: 'event',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			// statsAble: ['duration'],
			categories: ['datetime'],
    	template: 'inputs',
			fa_icon: 'far fa-business-time',
    	sort: ['old-new', 'new-old'],
    	filter_default_num: 1,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
    },
		{ code: 'timezone',
    	type: 'input',
			storeAs: 'string',
			isArray: false,
			importable: false,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['distrib'],
			converters: {  // check that value is within the available selection
				to: async function(){
					const momenttzLoad = await import('moment-timezone');
					const momenttz = momenttzLoad.default;
					return function(val){
						if(!!~momenttz.tz.names().indexOf(val)){
							return val;
						}else{
							return null;
						}
					}
				},
			},
			categories: ['datetime'],
    	template: 'inputs',
    	fa_icon: 'far fa-globe',
    	sort: ['A-Z/1-9', 'Z-A/9-1'],
    	filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
    },
		{ code: 'userselect',
			type: 'select',
			storeAs: 'id',
			isUserIds: true,
			isArray: false,
			usesUserInfo: true,
			importable: false,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['distrib'],
			categories: ['personal'],
			template: 'inputs',
			fa_icon: 'far fa-user',
			sort: ['A-Z/1-9', 'Z-A/9-1'],
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			],
			defValueInit: async function(value){
				if(value=='current'){
					return Meteor.userId();
				}else{
					return value;
				}
			}
		},
		{ code: 'valueselect',
    	type: 'select',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['distrib'],
			categories: ['category'],
    	template: 'inputs',
    	fa_icon: 'far fa-caret-square-down',
    	sort: ['A-Z/1-9', 'Z-A/9-1'],
    	filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
    },
		// { code: 'carouselselect',
		// 	type: 'select',
		// 	storeAs: 'number',
		// 	isArray: false,
		// 	importable: true,
		//  showInitSettings: true,
		//  bulkEditable: true,
		//  statsAble: ['text'],
		// 	categories: ['category'],
		// 	template: 'inputs',
		// 	fa_icon: 'far fa-conveyor-belt-alt',
		//  precision: 1,
		// 	sort: ['A-Z/1-9', 'Z-A/9-1'],
		// 	filter_default_num: 1,
		// 	filter: [
		// 		{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
		// 		{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
		// 		{ operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
		// 		{ operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
		// 		{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
		// 		{ operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
		// 	]
		// },
		{ code: 'namedselect',
			type: 'select',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			labelDisplay: true,
			statsAble: ['distrib'],
			categories: ['category'],
			template: 'inputs',
			fa_icon: 'far fa-chevron-square-down',
			sort: ['A-Z/1-9', 'Z-A/9-1'],
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			]
		},
		{ code: 'indexselect',
			type: 'select',
			storeAs: 'number',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			labelDisplay: true,
			statsAble: ['range', 'distrib'],
			categories: ['category'],
			template: 'inputs',
			fa_icon: 'far fa-caret-circle-down',
			opts: {min: 1, max: 5},
			precision: 1,
			sort: ['A-Z/1-9', 'Z-A/9-1'],
			filter_default_num: 1,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
				{ operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
				{ operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
				{ operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
			]
		},
		{ code: 'buttonselect',
			type: 'select',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			labelDisplay: true,
			statsAble: ['distrib'],
			categories: ['category'],
			template: 'inputs',
			fa_icon: 'fal fa-light-switch fa-rotate-90',
			sort: ['A-Z/1-9', 'Z-A/9-1'],
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			],
			color: (type, value)=>{
				if(type && type.colors && value)
					return type.colors[value];
			}
		},
		{ code: 'dropdownselect',
			type: 'select',
			storeAs: 'string',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			labelDisplay: true,
			statsAble: ['distrib'],
			categories: ['category'],
			template: 'inputs',
			fa_icon: 'fas fa-caret-square-down',
			sort: ['A-Z/1-9', 'Z-A/9-1'],
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			],
			color: (type, value)=>{
				if(type && type.colors && value)
					return type.colors[value];
			}
		},
    { code: 'tags',
    	type: 'input',
			storeAs: 'array.string',
			isArray: true,
			importable: true,
			showInitSettings: true,
			maxItems: 500,
			bulkEditable: true,
			statsAble: ['array'],
			categories: ['text'],
    	template: 'inputs',
    	fa_icon: 'far fa-tags',
			opts: {maxchar: 150, maxtags: 100},
    	sort: ['number of tags 1-9', 'number of tags 9-1'],
    	filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
    },
		{ code: 'userstags',
    	type: 'select',
			storeAs: 'array.id',
			isUserIds: true,
			isArray: true,
			usesUserInfo: true,
			importable: true,
			showInitSettings: true,
			maxItems: 500,
			bulkEditable: true,
			statsAble: ['array'],
			categories: ['personal'],
    	template: 'inputs',
    	fa_icon: 'far fa-user-tag',
			opts: {maxtags: 100},
    	sort: ['number of tags 1-9', 'number of tags 9-1'],
    	filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
    },
		{ code: 'categoriestags',
    	type: 'select',
			storeAs: 'array.string',
			isArray: true,
			importable: true,
			showInitSettings: true,
			maxItems: 500,
			bulkEditable: true,
			statsAble: ['array'],
			categories: ['category'],
    	template: 'inputs',
    	fa_icon: 'fal fa-tags fa-rotate-90',
			opts: {maxtags: 100},
    	sort: ['number of tags 1-9', 'number of tags 9-1'],
    	filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
    },
		{ code: 'multinamedselect',
			type: 'select',
			storeAs: 'array.string',
			isArray: true,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			labelDisplay: true,
			statsAble: ['array'],
			categories: ['category'],
			template: 'inputs',
			fa_icon: 'fas fa-tags fa-rotate-90',
			sort: ['A-Z/1-9', 'Z-A/9-1'],
			filter_default_num: 1,
			filter: [
				{ operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
				{ operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
				{ operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
				{ operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
				{ operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
			]
		},
    // { code: 'valuesuggest',
    //   name: 'Value Suggestion',
    //   type: 'select',
    //   fa_icon: 'fas fa-terminal'
    // },

		{ code: 'rating',
			type: 'input',
			storeAs: 'number',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['average', 'range', 'deviation', 'distrib'],
			categories: ['numeric', 'category'],
			template: 'inputs',
			fa_icon: 'fas fa-star',
			opts: {icon: 'star', min: 0, max: 10},
			precision: 1,
			sort: ['1-5', '5-1'],
			filter_default_num: 1,
			filter: [
				{ operator: 'greater_than', 					char_icon: '>', 	mongo_op: '$gt' },
				{ operator: 'lower_than', 						char_icon: '<', 	mongo_op: '$lt' },
        { operator: 'equal', 									char_icon: '=', 	mongo_op: '$eq', default: true, },
        { operator: 'not_equal', 							char_icon: '≠', 	mongo_op: '$ne' },
				{ operator: 'greater_than_or_equal', 	char_icon: '≥', 	mongo_op: '$gte' },
        { operator: 'lower_than_or_equal', 		char_icon: '≤', 	mongo_op: '$lte' },
    	],
		},
		{ code: 'voting',
			type: 'input',
			storeAs: 'number',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['average', 'range', 'deviation', 'distrib'],
			converters: {  // define a converter as voting has a restricted number of values, even if stored as a number
				to: async function(){
					return function(val){
						if(TypeCheck.isNumber(val)){
							const num = parseFloat(val);
							if(num > 0) return 1;
							else if(num <= 0) return -1;
							else return null;
						}else{
							return null;
						}
					}
				},
				// from: function(val){ // NOT IMPLEMENTED
				//
				// }
			},
			categories: ['numeric', 'category'],
			template: 'inputs',
			fa_icon: 'far fa-thumbs-up',
			opts: {icon: 'thumbs', min: -1, max: 1},
			precision: 1,
			sort: ['down-up', 'up-down'],
			filter_default_num: 1,
			filter: [
				{
					operator: 'equal',
					char_icon: '=',
					mongo_op: '$eq',
				},
				{
					operator: 'not_equal',
					char_icon: '≠',
					mongo_op: '$ne'
				},
			]
		},
		{ code: 'cumulvote',
			type: 'input',
			storeAs: 'number',
			isArray: false,
			importable: true,
			showInitSettings: true,
			bulkEditable: true,
			statsAble: ['average', 'range', 'deviation', 'distrib'],
			converters: {  // define a converter as cumulvote has a restricted number of values, even if stored as a number
				to: async function(){
					return function(val){
						if(TypeCheck.isNumber(val)){
							const num = parseFloat(val);
							if(num > 0) return 1;
							else if(num <= 0) return -1;
							else return null;
						}else{
							return null;
						}
					}
				},
				// from: function(val){ // NOT IMPLEMENTED
				//
				// }
			},
			categories: ['numeric', 'category'],
			template: 'inputs',
			fa_icon: 'far fa-thumbs-up',
			opts: {icon: 'thumbs', min: -1, max: 1},
			precision: 1,
			sort: ['down-up', 'up-down'],
			filter_default_num: 1,
			filter: [
				{
					operator: 'equal',
					char_icon: '=',
					mongo_op: '$eq',
				},
				{
					operator: 'not_equal',
					char_icon: '≠',
					mongo_op: '$ne'
				},
			]
		},

		{ code: 'file',
			type: 'file',
			storeAs: 'file',
			isArray: false,
			importable: false,
			showInitSettings: true,
			wide: 12,
			bulkEditable: false,
			statsAble: ['file'],
			categories: ['files'],
			template: 'inputs',
			fa_icon: 'far fa-file',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				// { operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        // { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        // { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        // { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        // { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
		},

		{ code: 'image',
			type: 'file',
			storeAs: 'file',
			isArray: false,
			importable: false,
			showInitSettings: true,
			wide: 12,
			bulkEditable: false,
			statsAble: ['file'],
			categories: ['files', 'multimedia'],
			template: 'inputs',
			fa_icon: 'far fa-file-image',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				// { operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        // { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        // { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        // { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        // { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
		},

		{ code: 'audio',
			type: 'file',
			storeAs: 'file',
			isArray: false,
			importable: false,
			showInitSettings: true,
			wide: 12,
			bulkEditable: false,
			statsAble: ['file'],
			categories: ['files', 'multimedia'],
			template: 'inputs',
			fa_icon: 'far fa-file-audio',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				// { operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        // { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        // { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        // { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        // { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
		},

		{ code: 'video',
			type: 'file',
			storeAs: 'file',
			isArray: false,
			importable: false,
			showInitSettings: false,
			wide: 12,
			bulkEditable: false,
			statsAble: ['file'],
			categories: ['files', 'multimedia'],
			template: 'inputs',
			fa_icon: 'far fa-file-video',
			sort: ['A-Z', 'Z-A'],  //1, -1
			filter_default_num: 1,
			filter: [
				// { operator: 'contains', 		fa_icon: 'fas fa-code fa-flip-horizontal', 			mongo_op: '$regex###' }, //### isreplaced by the value in the regex generated in FilterTools.rebuildFilter()
        // { operator: 'starts_with', 	fa_icon: 'fas fa-terminal', 										mongo_op: '$regex^###' },
        // { operator: 'ends_with', 		fa_icon: 'fas fa-terminal fa-flip-horizontal', 	mongo_op: '$regex###$' },
        // { operator: 'equal', 				char_icon: '=', 																mongo_op: '$eq', },
        // { operator: 'not_equal', 		char_icon: '≠', 																mongo_op: '$ne' }
    	]
		},

    { code: 'objectselect',
    	type: 'link',
			storeAs: 'id',
			isArray: false,
			importable: false,
			showInitSettings: false,
			// maxItems: 1,
			bulkEditable: true,
			statsAble: ['distrib'],
			categories: ['single'],
    	template: 'inputs',
    	fa_icon: 'fal fa-link fa-flip-horizontal',
    	sort: ['A-Z/1-9', 'Z-A/9-1'], //1; -1
    	filter_default_num: 1,
    	filter: [
        {
        	operator: 'is',
        	char_icon: '=',
        	mongo_op: '$eq',
        	default: true,
        },
        {
        	operator: 'is_not',
        	char_icon: '≠',
        	mongo_op: '$ne'
        },
    	]
    },
		{ code: 'multiselect',
    	type: 'link',
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			// maxItems: 100000000,
			bulkEditable: true,
			statsAble: ['array'],
			categories: ['multi'],
    	template: 'inputs',
    	fa_icon: 'fal fa-share-alt fa-rotate-270',
    	sort: ['A-Z/1-9', 'Z-A/9-1'], //1; -1
    	filter_default_num: 1,
    	filter: [
        {
        	operator: 'has',
        	char_icon: '=',
        	mongo_op: '$eq',
        	default: true,
        },
        {
        	operator: 'has_not',
        	char_icon: '≠',
        	mongo_op: '$ne'
        },
    	]
    },
    // { code: 'objectsuggest',
    //   name: 'Value Selection',
    //   type: 'link',
    //   fa_icon: 'far fa-caret-square-down'
    // },
    { code: 'table',
    	type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multi'],
    	template: 'table',
    	fa_icon: 'fal fa-table',
    	sort: ['number of records 1-9', 'number of records 9-1'],
    	defaultColumns: ['sub:val','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'columns',
    },
		{ code: 'tableh',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multi'],
			template: 'tableh',
			fa_icon: 'fas fa-table fa-rotate-270',
			sort: ['number of records 1-9', 'number of records 9-1'],
			defaultColumns: ['sub:val','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
		},
		{ code: 'calendar',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: true,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['datetime'],
			template: 'calendar',
			fa_icon: 'far fa-calendar',
			sort: ['number of records 1-9', 'number of records 9-1'],
			autofields: [
				{ auto: 'title', as: 'text', name: 'data_fields_auto_title', defVal: '' },
				{ auto: 'eventdate', as: 'startend', name: 'data_fields_auto_event_startend', req: true },
			],
			defaultColumns: ['displ','mod','sub:val'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all // 'startend'
			columnLabelKey: null, // no column selection for calendars, also hides the upper page count
			defaultPageSize: 1000,
		},
		{ code: 'agenda',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: true,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['datetime'],
			template: 'agenda',
			fa_icon: 'fal fa-calendar-minus',
			sort: ['number of records 1-9', 'number of records 9-1'],
			autofields: [
				{ auto: 'title', as: 'text', name: 'data_fields_auto_title', defVal: '' },
				{ auto: 'eventdate', as: 'startend', name: 'data_fields_auto_event_startend', req: true },
			],
			defaultColumns: ['displ','mod','sub:val'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all // 'startend'
			columnLabelKey: null, // no column selection for calendars, also hides the upper page count
			defaultPageSize: 1000,
		},
		{ code: 'cards',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multi'],
			template: 'cards',
			fa_icon: 'fal fa-address-card',
			sort: ['number of cards 1-9', 'number of cards 9-1'],
			defaultColumns: ['sub:val','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
		},
		{ code: 'cardssm',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multi'],
			template: 'cardssm',
			fa_icon: 'far fa-id-card-alt',
			sort: ['number of cards 1-9', 'number of cards 9-1'],
			defaultColumns: ['displ','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
		},
		{ code: 'tree',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['structure'],
			template: 'tree',
			fa_icon: 'far fa-sitemap',
			sort: ['number of cards 1-9', 'number of cards 9-1'],
			autofields: [
				{ auto: 'name', as: 'text', name: 'data_fields_auto_map_name', defVal: '' },
				{ auto: 'parent', as: 'objectselect', name: 'data_fields_auto_parent', req: true },
			],
			defaultColumns: ['displ','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			defaultPageSize: 1000,
		},
		{ code: 'kanbanlist',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['structure'],
			template: 'kanbanlist',
			fa_icon: 'fas fa-line-columns',
			sort: ['number of records 1-9', 'number of records 9-1'],
			autofields: [
				{ auto: 'task', as: 'text', name: 'data_fields_auto_checklist_task', defVal: '' },
				{ auto: 'order', as: 'order', name: 'data_fields_auto_checklist_order'},
				{ auto: 'category', as: ['dropdownselect',  'valueselect', 'namedselect',  'indexselect', 'buttonselect', 'categoriestags'], name: 'data_fields_auto_category', req: true },
			],
			defaultColumns: ['displ'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			defaultPageSize: 100,
		},
		{ code: 'indexlist',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multi'],
			template: 'indexlist',
			fa_icon: 'fas fa-indent',
			sort: ['number of records 1-9', 'number of records 9-1'],
			defaultColumns: ['displ'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
		},
		{ code: 'checklist',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multi'],
			template: 'checklist',
			fa_icon: 'fas fa-tasks',
			sort: ['number of records 1-9', 'number of records 9-1'],
			autofields: [
				{ auto: 'task', as: 'text', name: 'data_fields_auto_checklist_task', req: true, defVal: '' },
				{ auto: 'order', as: 'order', name: 'data_fields_auto_checklist_order'},
				{ auto: 'status', as: 'checkbox', name: 'data_fields_auto_checklist_status', req: true, defVal: false },
			],
			defaultColumns: ['displ'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			defaultPageSize: 50,
			noRedirectOnCreate: true,
		},
		{ code: 'bulletlist',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multi'],
			template: 'bulletlist',
			fa_icon: 'fas fa-list-ul',
			sort: ['number of records 1-9', 'number of records 9-1'],
			autofields: [
				{ auto: 'task', as: 'text', name: 'data_fields_auto_checklist_task', req: true, defVal: '' },
			],
			defaultColumns: ['displ'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			defaultPageSize: 50,
			noRedirectOnCreate: true,
		},
		{ code: 'orderlist',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multi'],
			template: 'orderlist',
			fa_icon: 'fas fa-list-ol',
			sort: ['number of records 1-9', 'number of records 9-1'],
			autofields: [
				{ auto: 'task', as: 'text', name: 'data_fields_auto_checklist_task', req: true, defVal: '' },
				{ auto: 'order', as: 'order', name: 'data_fields_auto_checklist_order', req: true},
			],
			defaultColumns: ['displ'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			defaultPageSize: 50,
			noRedirectOnCreate: true,
		},
		{ code: 'map',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['geographical'],
			template: 'map',
			fa_icon: 'far fa-map-marked-alt',
			sort: ['number of records 1-9', 'number of records 9-1'],
			autofields: [
				{ auto: 'name', as: 'text', name: 'data_fields_auto_map_name', defVal: '' },
				{ auto: 'position', as: ['latlng','latlngmap'], name: 'data_fields_auto_map_latlng', req: true },
			],
			defaultColumns: ['displ','sub:val'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all // 'startend'
			columnLabelKey: null, // no column selection for calendars, also hides the upper page count
			defaultPageSize: 1000,
		},
		{ code: 'panel',
    	type: 'object',
			canBeMain: false,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 1,
			categories: ['single'],
    	template: 'panel',
    	fa_icon: 'far fa-list-alt',
    	sort: ['A-Z/1-9', 'Z-A/9-1'],
    	defaultColumns: ['displ', 'sub:val'],
			columnLabelKey: null,
    },
		{ code: 'namedlink',
			type: 'object',
			canBeMain: false,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 1,
			categories: ['single','multimedia'],
			template: 'namedlink',
			fa_icon: 'fas fa-external-link-square-alt',
			sort: ['A-Z/1-9', 'Z-A/9-1'],
			autofields: [
				{ auto: 'title', as: 'text', name: 'data_fields_auto_title', defVal: '' },
				{ auto: 'link', as: 'url', name: 'data_fields_auto_url', req: true },
			],
			defaultColumns: ['displ', 'sub:val'],
			columnLabelKey: null,
		},
		{ code: 'gallery',
    	type: 'object',
			canBeMain: true,
			inlinable: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multimedia'],
    	template: 'gallery',
    	fa_icon: 'fas fa-images',
    	sort: ['number of images 1-9', 'number of images 9-1'],
			autofields: [
				{ auto: 'name', as: 'text', name: 'data_fields_auto_name', defVal: '' },
		    { auto: 'image', as: 'image', name: 'data_fields_auto_image', req: true },
			],
    	defaultColumns: ['sub:val','gallery'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			additionalCreateTemplates: ['create_bulk_gallery'], // title key by convention: template_create_bulk_gallery
    },
		{ code: 'cardgallery',
			type: 'object',
			canBeMain: true,
			inlinable: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multimedia'],
			template: 'cardgallery',
			fa_icon: 'far fa-images',
			sort: ['number of images 1-9', 'number of images 9-1'],
			autofields: [
				{ auto: 'name', as: 'text', name: 'data_fields_auto_name', defVal: '' },
				{ auto: 'image', as: 'image', name: 'data_fields_auto_image', req: true },
			],
			defaultColumns: ['sub:val','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			additionalCreateTemplates: ['create_bulk_cardgallery'], // title key by convention: template_create_bulk_cardgallery
		},
		{ code: 'minicardgallery',
			type: 'object',
			canBeMain: true,
			inlinable: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multimedia'],
			template: 'minicardgallery',
			fa_icon: 'fal fa-images',
			sort: ['number of images 1-9', 'number of images 9-1'],
			autofields: [
				{ auto: 'name', as: 'text', name: 'data_fields_auto_name', defVal: '' },
				{ auto: 'image', as: 'image', name: 'data_fields_auto_image', req: true },
			],
			defaultColumns: ['sub:val','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			additionalCreateTemplates: ['create_bulk_minicardgallery'], // title key by convention: template_create_bulk_minicardgallery
		},
		{ code: 'folder',
			type: 'object',
			canBeMain: true,
			inlinable: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 10000,
			statsAble: ['array'],
			categories: ['multimedia', 'files'],
			template: 'folder',
			fa_icon: 'far fa-folder-open',
			sort: ['number of files 1-9', 'number of files 9-1'],
			autofields: [
				{ auto: 'file', as: ['file','image','audio','video'], name: 'data_fields_auto_file', req: true },
			],
			defaultColumns: ['sub:val','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			additionalCreateTemplates: ['create_bulk_folder'], // title key by convention: template_create_bulk_folder
		},
		{ code: 'audiolist',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multimedia'],
			template: 'audiolist',
			fa_icon: 'far fa-volume-up',
			sort: ['number of audio files 1-9', 'number of audio files 9-1'],
			autofields: [
				{ auto: 'audio', as: 'audio', name: 'data_fields_auto_audio', req: true },
			],
			defaultColumns: ['sub:val','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
		},
		{ code: 'videolist',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multimedia'],
			template: 'videolist',
			fa_icon: 'fas fa-video',
			sort: ['number of video files 1-9', 'number of video files 9-1'],
			autofields: [
				{ auto: 'video', as: 'video', name: 'data_fields_auto_video', req: true },
			],
			defaultColumns: ['sub:val','sub:inlinable'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
		},
		{ code: 'fullcontent',
			type: 'object',
			canBeMain: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multimedia'],
			template: 'fullcontent',
			fa_icon: 'fas fa-expand-wide',
			sort: ['number of records 1-9', 'number of records 9-1'],
			defaultColumns: ['displ'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			defaultPageSize: 1,
			noRedirectOnCreate: true,
		},

		{ code: 'discussion',
			type: 'object',
			canBeMain: true,
			inlinable: true,
			storeAs: 'array.id',
			isArray: true,
			importable: false,
			showInitSettings: false,
			maxItems: 100000000,
			statsAble: ['array'],
			categories: ['multimedia'], //'text', 'personal', 'files'
			template: 'discussion',
			fa_icon: 'fas fa-comments',
			sort: ['number of messages 1-9', 'number of messages 9-1'],
			autofields: [
				{ auto: 'message', as: ['textblock','richtext','text'], name: 'data_fields_auto_message', defVal: '',  undel: true },
				{ auto: 'parent', as: 'objectselect', name: 'data_fields_auto_parent', ro: true },
				{ auto: 'file', as: ['file','image','audio','video'], name: 'data_fields_auto_file' },
			],
			defaultColumns: ['sub:val','gallery','file','image','audio','video'],  //['displ','on','by','mod','modby'] // sub:all, sub:val sub:obj is interpreted to add all sub-columns depending on single value or object or all
			columnLabelKey: 'fields',
			// additionalCreateTemplates: ['create_bulk_discussion'], // title key by convention: template_create_bulk_discussion
			noDefaultCreateButton: true,
			defaultPageSize: 100,
			noRedirectOnCreate: true,
		},


		// { code: 'kanban',
    //   name: 'Kanban board',
    //   type: 'object',
		// 	 canBeMain: true,
    //   fa_icon: 'fal fa-columns'
    // },

		// { code: 'gant', -> fullcalendar.io scheduler? 480 usd
		//   name: 'gant chart',
		//   type: 'object',
		// 	 canBeMain: true,
		//   fa_icon: 'fas fa-container-storage fa-rotate-90'
		// },


// Ranked values dropdown / value-label dropdown

	],
	isField: function (fieldCode) { //SystemFields.isField(fieldCode);
		return !!(_.findWhere(this.fields, { code: fieldCode }));
	},
	isFieldType: function (fieldCode, fieldType) { //SystemFields.isFieldType(fieldCode,fieldType);
		const field = _.findWhere(this.fields, { code: fieldCode });
		return (field) ? (field.type == fieldType) : false;
	},

	// get bunch of types
	inputselectFields: function (category) {
		return _.filter(this.fields, function (field) {
			return (field.type == 'input' || field.type == 'select' || field.type == 'file') && (!category || !!~field.categories.indexOf(category));
		});
	},
	// get typesS
	inputFields: function (category) {
		return _.filter(this.fields, function (field) {
			return field.type == 'input' && (!category || !!~field.categories.indexOf(category));
		});
	},
	selectFields: function (category) {
		return _.filter(this.fields, function (field) {
			return field.type == 'select' && (!category || !!~field.categories.indexOf(category));
		});
	},
	fileFields: function (category) {
		return _.filter(this.fields, function (field) {
			return field.type == 'file' && (!category || !!~field.categories.indexOf(category));
		});
	},
	linkFields: function (category) {
		return _.filter(this.fields, function (field) {
			return field.type == 'link' && (!category || !!~field.categories.indexOf(category));
		});
	},
	objectFields: function (category) {
		return _.filter(this.fields, function (field) {
			return field.type == 'object' && (!category || !!~field.categories.indexOf(category));
		});
	},
	tabFields: function (category) {
		return _.filter(this.fields, function (field) {
			return field.type == 'tab' && (!category || !!~field.categories.indexOf(category));
		});
	},

	//utils
	getFieldType: function (fieldCode) {
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected;
		else
			throwError(5040, {fieldCode});
	},
	getName: function (fieldCode) {
		return Locale.translate('fields_name_'+fieldCode);
	},
	getType: function (fieldCode) {
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.type;
		else
			throwError(5040, {fieldCode});
	},
	getTemplateName: function (fieldCode) {
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.template;
		else
			throwError(5040, {fieldCode});
	},
	getIconName: function (fieldCode) { //SystemFields.getIconName('table');
		if(fieldCode){
			const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
			if (fieldSelected)
			return fieldSelected.fa_icon;
			else{ //TODO
				console.log("getIconName not found", fieldCode, new Error().stack);
				return 'fas fa-question'; //if there's too many errors from here
				// throwError(5040, {fieldCode});
			}
		}else{
			console.log("getIconName empty fieldcode, ignoring");
		}
	},
	getAdditionalCreateTemplates(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.additionalCreateTemplates;
		else
			throwError(5040, {fieldCode});
	},
	getNoDefaultCreateButton(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.noDefaultCreateButton;
		else
			throwError(5040, {fieldCode});
	},
	getColumnLabelKey: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.columnLabelKey;
		else
			throwError(5040, {fieldCode});

	},
	getDefaultValue: function (fieldCode) { //SystemFields.getDefaultValue('table');
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.defVal;
		else
			throwError(5040, {fieldCode});
	},
	// getInitedDefaultValue: function (fieldCode) { //SystemFields.getDefaultValue('table');
	// 	const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
	// 	if (fieldSelected)
	// 		return fieldSelected.defValueInit;
	// 	else
	// 		throwError(5040, {fieldCode});
	// },
	getAutofields: function (fieldCode) { //SystemFields.getAutofields('table');
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.autofields;
		else
			throwError(5040, {fieldCode});
	},
	shouldRedirectAfterCreation: function (fieldCode) { //SystemFields.shouldRedirectAfterCreation('table');
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return !fieldSelected.noRedirectOnCreate;
		else
			throwError(5040, {fieldCode});
	},
	canBeMainObject: function (fieldCode) { //SystemFields.getAutofields('table');
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.canBeMain;
		else
			throwError(5040, {fieldCode});
	},
	getDefaultOptions: function (fieldCode) { //SystemFields.getDefaultOptions('table');
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.opts;
		else
			throwError(5040, {fieldCode});
	},
	getDefaultSettings: function (fieldCode) { //SystemFields.getDefaultSettings('money');
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.defaultSettings || {};
		else
			throwError(5040, {fieldCode});
	},
	getDefaultPageSize: function (fieldCode) { //SystemFields.getDefaultPageSize('money');
			const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
			if (fieldSelected)
				return fieldSelected.defaultPageSize || null;
			else
				throwError(5040, {fieldCode});
		},
		getPrecision: function (fieldCode) { //SystemFields.getPrecision('money');
				const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
				if (fieldSelected)
					return fieldSelected.precision || (fieldSelected.opts && fieldSelected.opts.step) || null;
				else
					throwError(5040, {fieldCode});
			},

	// hasAutofields: function (fieldCode) { //SystemFields.hasAutofields('table');
	// 	return !!SystemFields.hasAutofields(fieldCode);
	// },



	getFilterOperators: function (fieldCode) { //SystemFields.getFilterOperators
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.filter;
		else
			throwError(5040, {fieldCode});
	},
	getFilterOperator: function (fieldCode, operator) { //SystemFields.getFilterOperator
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected) {
			const operatorSelected = _.findWhere(fieldSelected.filter, { operator });
			if (operatorSelected)
				return operatorSelected;
			else
				throwError(5041, {fieldCode, operator});
		} else
			throwError(5040, {fieldCode});
	},
	getFilterOperatorFromMongoFilter: function (fieldCode, mongo_op) { //SystemFields.getFilterOperator
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected) {
			const operatorSelected = _.findWhere(fieldSelected.filter, { mongo_op });
			if (operatorSelected)
				return operatorSelected;
			else
				throwError(5042, {fieldCode, mongo_op});
		} else
			throwError(5043, {fieldCode});
	},
	getDefaultFilterOperators: function (fieldCode) {
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return _.first(fieldSelected.filter, fieldSelected.filter_default_num);
		else
			throwError(5040, {fieldCode});
	},
	getFilterOperatorName: function(operator){ //SystemFields.getFilterOperatorName
		return Locale.translate('fields_operator_'+operator);
	},

	getDefaultColumns: function (fieldCode) {
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.defaultColumns;
		else
			throwError(5040, {fieldCode});
	},

	isArrayField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.isArray;
		else
			throwError(5040, {fieldCode});
	},
	isNumericField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.storeAs == 'number';
		else
			throwError(5040, {fieldCode});
	},
	isUserField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return !!fieldSelected.isUserIds;
		else
			throwError(5040, {fieldCode});
	},
	isBooleanField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.storeAs == 'boolean';
		else
			throwError(5040, {fieldCode});
	},
	isDateField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return !!~fieldSelected.storeAs.indexOf('date');
		else
			throwError(5040, {fieldCode});
	},
	isTimeField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return !!~fieldSelected.storeAs.indexOf('time');
		else
			throwError(5040, {fieldCode});
	},
	isHtmlField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return !!~fieldSelected.storeAs.indexOf('html');
		else
			throwError(5040, {fieldCode});
	},
	isDateTimeField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return !!~fieldSelected.storeAs.indexOf('datetime');
		else
			throwError(5040, {fieldCode});
	},
	isFileField: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return !!~fieldSelected.storeAs.indexOf('file');
		else
			throwError(5040, {fieldCode});
	},

	hasColorAbility: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return !!fieldSelected.color;
		else
			throwError(5040, {fieldCode});
	},
	getColor: function(fieldCode, type, value){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return _.isFunction(fieldSelected.color) && fieldSelected.color(type, value);
		else
			throwError(5040, {fieldCode});
	},

	getFieldTypesStoredAs: function(storeAs){
		if(_.isArray(storeAs)){
			return _.filter(this.fields, field => !!~storeAs.indexOf(field.storeAs)).map(field => field.code);
		}else{
			return _.filter(this.fields, field => field.storeAs == storeAs).map(field => field.code);
		}
	},
	getListOfObjectFields: function(){
		return _.filter(this.fields, function (field) {
			return field.type == 'object' && field.isArray == true; // && field.maxItems > 1;
		}).map(o => o.code);
	},
	getListOfImportableFields: function(){
		return _.filter(this.fields, function (field) {
			return field.importable == true;
		}).map(o => o.code);
	},

	canHaveAValue: function (fieldCode) { //SystemFields.canHaveAValue(fieldCode);
		return SystemFields.isFieldType(fieldCode, 'input') || SystemFields.isFieldType(fieldCode, 'select') || SystemFields.isFieldType(fieldCode, 'link') || SystemFields.isFieldType(fieldCode, 'file');
	},
	canHaveMultipleData: function (fieldCode) { //SystemFields.canHaveMultipleData(fieldCode);
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.type == 'object' && fieldSelected.isArray && fieldSelected.maxItems > 1;
		else
			throwError(5040, {fieldCode});
	},
	isInlinableObject: function (fieldCode) { //SystemFields.isInlinableObject(fieldCode);
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.type == 'object' && fieldSelected.inlinable;
		else
			throwError(5040, {fieldCode});
	},
	isBulkEditable: function (fieldCode) { //SystemFields.isBulkEditable(fieldCode);
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.bulkEditable;
		else
			throwError(5040, {fieldCode});
	},
	isLabelDisplay: function (fieldCode) { //SystemFields.isLabelDisplay(fieldCode);
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.labelDisplay;
		else
			throwError(5040, {fieldCode});
	},
	isStatsAble: function (fieldCode) { //SystemFields.isStatsAble(fieldCode);
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.statsAble;
		else
			throwError(5040, {fieldCode});
	},
	isSingletonObject: function(fieldCode){
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.type == 'object' && fieldSelected.isArray && fieldSelected.maxItems == 1;
		else
			throwError(5040, {fieldCode});
	},
	canHaveCalculableValue: function (fieldCode) { //SystemFields.canHaveAValue(fieldCode);
		return SystemFields.isFieldType(fieldCode, 'input') || SystemFields.isFieldType(fieldCode, 'select');
	},
	isWideField: function (fieldCode) { //SystemFields.isWideField(fieldCode);
		const fieldSelected = _.findWhere(this.fields, { code: fieldCode });
		if (fieldSelected)
			return fieldSelected.wide;
		else
			throwError(5040, {fieldCode});
	},

	//metadata for types
	metaTypes: [
		{_id:'displ', as:'text', dir:1},
		{_id:'displc', as:'text', dir:1},
		{_id:'on', as:'datetime', dir:-1},
		{_id:'by', as:'userselect', dir:1},
		{_id:'mod', as:'datetime', dir:-1},
		{_id:'modby', as:'userselect', dir:1},
	],
	getMetaType: function(metaId){
		return SystemFields.resolvedName(_.findWhere(SystemFields.metaTypes, {_id: metaId}));
	},
	resolvedName: function(metaType){
		if(metaType && metaType._id){
			metaType.name = Locale.translate('metatype_name_'+metaType._id);
		}
		return metaType;
	},
	getMetaTypesIn: function(arrayMetaIds){
		const metaSelected = [];
		for(let i = 0; i < SystemFields.metaTypes.length; i++) {
			if(!!~arrayMetaIds.indexOf(SystemFields.metaTypes[i]._id)){
					metaSelected.push(SystemFields.resolvedName(SystemFields.metaTypes[i]));
			};
		}
		return metaSelected;
	},
	getMetaTypesAs: function(arrayMetaAs){
		const metaSelected = [];
		for(let i = 0; i < SystemFields.metaTypes.length; i++) {
			if(!!~arrayMetaAs.indexOf(SystemFields.metaTypes[i].as)){
					metaSelected.push(SystemFields.resolvedName(SystemFields.metaTypes[i]));
			};
		}
		return metaSelected;
	},
	isMetaType: function(metaId){
		if(metaId.length < 17){ //documentIds are 17 chars length by default, let's take a shortcut as metas are shorter
			for (var i = 0; i < SystemFields.metaTypes.length; i++) {
				if(SystemFields.metaTypes[i]._id == metaId){
					return true;
				}
			}
		}
		return false;
	}
};

if(Meteor.isServer){
	SystemFields.userDataTypes = SystemFields.fields.filter((asType)=>{ return !!asType.usesUserInfo}).map((as)=>{ return as.code});
	// console.log("USERDATATYPES", SystemFields.userDataTypes);
}

if(Meteor.isClient){
	import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';

	Template.registerHelper('SystemFields', function(){
		return SystemFields;
	});

	// Template.registerHelper('typeInitedDefaultValue', function(type){
	// 	if(type && type.as){
	// 		const initFn = SystemFields.getInitedDefaultValue(type.as);
	// 		if(!initFn){
	// 			if(!s.isBlank(type.defVal)){
	// 				return type.defVal;
	// 			}
	// 		}else{
	// 			const template = Template.instance();
	// 			if(!template.initDefVal){
	// 				template.initDefVal = new ReactiveVar();
	// 			}
	// 			if(template.typeDefVal != type.defVal){
	// 				template.typeDefVal = type.defVal;
	// 				Meteor.defer(async ()=>{
	// 					template.initDefVal.set(await initFn(type.defVal));
	// 				});
	// 			}
	//
	// 			return initDefVal.get();
	// 		}
	// 	}
	// });
}

if(Meteor.isDevelopment){
	if(!global.DEV) global.DEV = {};
	global.DEV.SystemFields = SystemFields;
}
