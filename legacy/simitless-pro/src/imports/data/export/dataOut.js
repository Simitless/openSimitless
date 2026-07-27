import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { Types } from '/imports/database/collections/types.js';
import { Graphs } from '/imports/database/collections/graphs.js';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import Users from '/imports/tools/users.js';

//console.log("LOAD dataOut.js");

export const GRAPHLIMIT = 200000;  // 20k values limit.

export const DataOut = {  // import { DataOut } from '/imports/data/export/dataOut.js';
	// type, columns, data (any iterable) are mandatory, other options allow transformation
	table: function (app, type, columns, data, {allowIncomplete = false, header = true, mapColumns = null, parseColumns = null, nonISODates = false}){
		SimLog.debug("EXPORT table", {type, columns, data, allowIncomplete, header, mapColumns, parseColumns, nonISODates});
		if(mapColumns && mapColumns.length != columns.length){ throw new Error("mapColumns should match the length of columns"); }

		const table = [];
		// get types information and build header line if required
		const columnDetails = columns.map((c)=>{ return DataOut._getColumnDetails(app, c, type); });
		if(header){ table.push(columnDetails.map((c)=>{ return Locale.field(c, 'name', app) }));	}

		// extract each line to an array or an object depending on options
		for(let d of data) {
			const line = (mapColumns)? {}:[];
			columnDetails.forEach((column, k)=>{
				const dataEntry = DataOut._getValueForColumnFromData(type, column, d, nonISODates);
				if (!allowIncomplete && (s.isBlank(dataEntry) || (column.as === "number" && !TypeCheck.isNumber(dataEntry)))){
					return;
				}
				if(mapColumns){
					line[mapColumns[k]] = (parseColumns && parseColumns[column._id])? parseColumns[column._id](dataEntry): dataEntry;
				}else{
					line.push((parseColumns && parseColumns[column._id])? parseColumns[column._id](dataEntry) : dataEntry);
				}
			});
			table.push(line);
		}
		SimLog.debug("DATAOUT.TABLE-DONE", table);
		return table;
	},
	_getValueForColumnFromData(type, column, data, nonISODate) {
		SimLog.debug("EXPORT _getValueForColumnFromData", {type, column, data, nonISODate});
		const value = data[column._id];
		if (column._id == "modby" || column._id == "by") {
			return Users.getRepresentationName(value);
		} else if (column._id == "mod" || column._id == "on" || column._id == "displ") {
			return value;
		} else if (type && type.prts && type.prts.length > 0 && !!~type.prts.indexOf(column._id)) {
			const displayData = DataManager.getCollection(column._id).findOne({ _id: data.prts[type.prts.indexOf(column._id)] }, { fields: { displ: 1, displc: 1 } });
			if (displayData && !s.isBlank(displayData.displ))
					return parseOutHTML(displayData.displ);
		} else if (SystemFields.canHaveAValue(column.as)) {
			if (SystemFields.isFieldType(column.as, "link")) {
				if(column.link){
					if(value){
						const subData = DataManager.getCollection(column.link).findOne({ _id: value }, { fields: { displ: 1, displc: 1 } });
						if(subData){
							return parseOutHTML(subData.displ);
						}else{
							return "";
						}
					}
				}else{
					console.error("LINK DOES NOT SEEM TO BE LINKED in type", column);
					return value;
				}
			}else if (TypeCheck.isNumber(value) && SystemFields.isNumericField(column.as)) {
				return parseFloat(value);
			}else if(nonISODate && SystemFields.isDateField(column.as)){
				return new Date(value);
			}else if(SystemFields.isUserField(column.as)){
				if(_.isArray(value) && value.length > 0){ // multiple users selected
					return value.map((v)=>{ return Users.getRepresentationName(v)}).join(', ');
				}else{ // single user selected
					return Users.getRepresentationName(value);
				}
			}else if(SystemFields.isFileField(column.as)){
				if(value && value.key) return value.key;
			}else{
				return value;
			}
		} else {
			if (SystemFields.canHaveMultipleData(column.as)) {
				return (value && value.length) ? value.length : 0;;
			} else {
				if (value && value[0]) {
					SimLog.findIn(value);
					const subData = DataManager.getCollection(column._id).findOne({ _id: { $in: value } });
					if (subData && subData._id) {
						return parseOutHTML(subData.displ);
					} else return "";
				}
			}
		}
		return value;
	},
	_getColumnDetails: function (app, columnId, type) {
		SimLog.debug("EXPORT _getColumnDetails", {app, columnId, type});
		const meta = SystemFields.getMetaType(columnId);
		if(meta){
			return meta;
		}else if(type && type.prts && type.prts.length > 0 && type.prts[type.prts.length - 1] && !!~type.prts.indexOf(columnId)){
			const parentType = Types.findOne({_id: columnId}, {fields: {as: 1, i18n: 1, appId: 1, link: 1}});
			return {_id: columnId, name: (parentType) ? Locale.field(parentType, 'name', app) : Locale.translate('metatype_name_parent'), as: "link", link: parentType.link};
		}else{
			const column = Types.findOne({ _id: columnId }, {fields: {i18n: 1, appId: 1, as: 1, link: 1}});
			if (column)
				return column;
			else
				return {_id: columnId, name: columnId, as: "text"};
		}
	},
	fileName: function (object, fileType, app) {
		SimLog.debug("EXPORT fileName", {object, fileType, app});
		return Locale.field(object, 'name', app) + " " + (new Date()).toISOString() + "." + fileType;
	},
	csv: function (app, type, columns, data, {allowIncomplete = false}) {
		SimLog.debug("EXPORT csv", {type, columns, data, allowIncomplete});
		return require('papaparse').unparse(DataOut.table(app, type, columns, data, {allowIncomplete}));
	},
	fetchData: function(typeId, parent, search, publicationId){
		SimLog.debug("EXPORT fetchData", {typeId, parent, search, publicationId});
		const settings = {};
    if(search.sort) settings.sort = search.sort;
    if(search.limit) settings.limit = search.limit;

    const queryFilt = {typeId: typeId, override: {$ne: true}};

    if(parent && parent[typeId] && parent[typeId].length > 0){
			SimLog.findIn(parent[typeId]);
      queryFilt._id = {"$in": (search && search.ids && _.isArray(search.ids) && search.ids.length > 0 && _.union(parent[typeId], search.ids)) || parent[typeId]};
    }else{
			if(search && search.ids && _.isArray(search.ids) && search.ids.length > 0){
				queryFilt._id = {$in: search.ids};
			}
		}

    if(search.filter && !_.isEmpty(search.filter)){
      const rebuiltFilters = FilterTools.rebuildFilter(search.filter);
      if (rebuiltFilters) {
        if (rebuiltFilters.$and) queryFilt.$and = rebuiltFilters.$and;
        else if (rebuiltFilters.$or) queryFilt.$or = rebuiltFilters.$or;
      }
    }

		if(search.text && search.text.length && text.length > 0){
			queryFilt.$text = {
				$search: search.text,
				// $language: MongoUtils.languageTextSearchCheck(search.lang && search.lang.split("-")[0]),
			};
		}

		if(publicationId){
    	queryFilt[publicationId] = true; // find from specific publication "type.data.list"
		}
		SimLog.debug("EXPORT fetched", {queryFilt, settings});
		return DataManager.getCollection(typeId).find(queryFilt, settings);
	},
	GRAPHLIMIT,
	graphData: function (app, graphSerie, publicationId = null) {
		const settings = { fields: {} };

		const graph = Graphs.findOne({ _id: graphSerie.graphId });
		check(graph, Object);

		const type = Types.findOne(graph.typeId, {fields: {prts: 1, sub: 1, linked: 1, }});

		const columns = _.keys(graphSerie.src).map((c)=>{
			const col = DataOut._getColumnDetails(app, graphSerie.src[c], type); //cache the type details as it is called in a massive loop later
			col.goingTo = c; // keep track of where this column is going to for mapping it later
			settings.fields[col._id] = 1;
			return col;
		});

		if (graphSerie.cache == "page") {
			if (graph.skip) settings.skip = graph.skip;
			if (graph.limit) settings.limit = graph.limit;
		} else {
			settings.limit = GRAPHLIMIT;
		}
		// sort data by axes then by whatever is defined in the graph definition, if any
		settings.sort = [[graphSerie.src.x || graphSerie.src.value, 1]];
		if (graph.sort && _.isArray(graph.sort) && graph.sort.length > 0) settings.sort.push(...graph.sort); //TODO add the case the sort structure is an object

		const queryFilt = {
			$and: [
				{[graphSerie.src.x || graphSerie.src.label]: { $exists: true, $nin: ["", null, []] }},
				{[graphSerie.src.y || graphSerie.src.value]: { $exists: true, $nin: ["", null, []] }},
				{typeId: graph.typeId,	override: { $ne: true }}
			]
		};

		if(graph && graph.ids && _.isArray(graph.ids) && graph.ids.length > 0){
			queryFilt._id = {$in: graph.ids};
		}

		if(publicationId){ queryFilt[publicationId] = true; }

		if (graph.filter && !_.isEmpty(graph.filter)) {
			const rebuiltFilters = FilterTools.rebuildFilter(graph.filter);
			if (rebuiltFilters && rebuiltFilters.$and)
				queryFilt.$and.push.apply(queryFilt.$and, rebuiltFilters.$and);
			else if (rebuiltFilters && rebuiltFilters.$or)
				queryFilt.$or = rebuiltFilters.$or;
		}

		if(graph.text && praph.text.length && graph.text.length > 0){
			queryFilt.$text = {
				$search: graph.text,
				// $language: MongoUtils.languageTextSearchCheck(lang && lang.split("-")[0]),
			};
		}

		if (graph.parentId) queryFilt.prts = graph.parentId;

		return DataManager.getCollection(graph.typeId).find(queryFilt, settings).map((d) => {
			const line = {};
			for (let i = 0; i < columns.length; i++) {
				line[columns[i].goingTo] = DataOut._getValueForColumnFromData(type, columns[i], d);
			}
			return line;
		});
	}
}
