import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { dbSchema } from '/imports/database/dbschema.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { TypeCheck } from '/imports/tools/typeCheck.js';
import { Types } from '/imports/database/collections/types.js';
import sanitizeHtml from '/imports/tools/sanitizeHtml.js';
import throwError from '/imports/tools/throwError.js';
import {check, Match} from '/imports/security/extendCheck.js';

//console.log("LOAD updateDataFunctions.js");

export const UpdateDataFunctions = { // const { UpdateDataFunctions } = await import('/imports/data/input/client/updateDataFunctions.js');
	updateData: function (trackId, callerId, userId, typeId, dataId, fieldCodes, values) {
		SimLog.path({callerId, userId, trackId, typeId, dataId, fieldCodes, values});
		check(trackId, String);
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(fieldCodes, Match.OneOf(String, [String]));
		check(values, Match.OneOf(Match.Any, [Match.Any]));

		if (Meteor.isDevelopment && values == "[object Object]") console.warn("WARN updateData, value is object...", trackId, JSON.stringify(values));

		const isValuesArray = TypeCheck.isArray(fieldCodes);

		const fieldCodesArray = (isValuesArray) ? fieldCodes : [fieldCodes];
		const valuesArray = (isValuesArray) ? values : [values];

		if (fieldCodesArray.length != valuesArray.length)
			throwError(5053, {collection: 'data.'+typeId, fieldCode: fieldCode, values:values, callId: 'e5053_03'});

		const isDynamicField = _.intersection(dbSchema.DATA.Single,fieldCodesArray).length <= 0;

		const data = DataManager.getCollection(typeId).findOne({ _id: dataId });
			if(!data) throwError(5054, {collection: 'data.'+typeId, typeId, dataId, callId: 'e5054_04'});

		const dataType = Types.findOne({ _id: typeId });
		const types = dataType.sub;

		for (let f = 0; f < fieldCodesArray.length; f++) {
			const fieldCode = fieldCodesArray[f];

			const splittedField = fieldCode.split(".");
			const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

			if(isDynamicField && !(dataType && ~types.indexOf(fieldCode))) {
					// security, has the fieldCode been tempered with?
				throwError(5055, {collection: 'data.'+dataType._id, fieldCode: fieldCode, callId: 'e5055_05'});
			}
		}

		const set = {};

		for (let f = 0; f < fieldCodesArray.length; f++) {
			const fieldCode = fieldCodesArray[f];
			const value = valuesArray[f];

			if(!(types && ~types.indexOf(fieldCode))){ // The field is a fixed field, not a dynamic one defined in Types
				//ensure any number is recorded as a number
				if (TypeCheck.isNumber(value)) { // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side and underscore checks inner type, not actual content.
					set[fieldCode] = parseFloat(value);
				} else {
					set[fieldCode] = value;
				}
			}else{ // The field is a dynamic field defined in Types
				const subType = Types.findOne({_id: fieldCode});
				// if field is a number-compatible, ensure number is in a numeric field as well (so that phone numbers in a text field starting as +33 or 06 don't get shortened
				if (TypeCheck.isNumber(value) && SystemFields.isNumericField(subType.as)) {
					const precision = subType.opts && subType.opts.step || SystemFields.getPrecision(subType.as);
					if(precision){
						const factor = 1/precision;
						set[fieldCode] = Math.round(parseFloat(value)*factor)/factor;
					}else{
						set[fieldCode] = parseFloat(value);
					}
				} else {
					set[fieldCode] = value;
				}
				// NO OTHER TRANSFORMATIONS AND CHECKS ON CLIENT TO MAKE IT LIGHT
				// if(SystemFields.isHtmlField(subType.as)){
				// 	console.log("sanitize HTML", set[fieldCode], sanitizeHtml(set[fieldCode]));
				// 	set[fieldCode] = sanitizeHtml(set[fieldCode]);
				// }
			}
		}

		// console.log("client update #5", {thisNow: this, Meteor, dataId, set, typeId});
		DataManager.getCollection(typeId).update({_id: dataId}, {$set : set}, (()=>{}));
	},
	addData: function (callerId, userId, typeId, dataId, fieldCode, value, uniqueValueFlag) {
		SimLog.path({callerId, userId, typeId, dataId, fieldCode, value, uniqueValueFlag});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(fieldCode, String);
		check(value, Match.Any);
		check(uniqueValueFlag, Match.Maybe(Boolean));

		if (!dataId) { throwError(5051, {collection: 'data.'+typeId, callId: 'e5051_06'}); }
		if (!fieldCode) { throwError(5052, {collection: 'data.'+typeId, callId: 'e5052_07'}); }

		const isDynamicField = !~dbSchema.DATA.Array.indexOf(fieldCode);

		const data = DataManager.getCollection(typeId).findOne({ _id: dataId });
			if(!data) throwError(5054, {collection: 'data.'+typeId, dataId: dataId, callId: 'e5054_08'});

		const dataType = Types.findOne({ _id: typeId });
		const types = dataType.sub;

		const splittedField = fieldCode.split(".");
		const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

		// if(Meteor.isDevelopment) console.log("add value to DATA object, context:", JSON.stringify({isDynamicField, types, data, typeId, dataType}));

		if ((isDynamicField && !(dataType && ~types.indexOf(fieldCode)))) { // security, has the fieldCode been tempered with?
			throwError(5055, {collection: 'data.'+dataType._id, fieldCode: fieldCode, callId: 'e5055_09'});
		}

		const set =  {}
		const push = {};

		if(dataType && dataType.as){
			const subType = Types.findOne({_id: fieldCode});
			// if field is a number-compatible, ensure number is a number (so that phone numbers in a text field starting as +33 or 06 don't get shortened
			if (TypeCheck.isNumber(value) && SystemFields.isNumericField(subType.as)) {
				const precision = subType.opts && subType.opts.step || SystemFields.getPrecision(subType.as);
				if(precision){
					const factor = 1/precision;
					push[fieldCode] = Math.round(parseFloat(value)*factor)/factor;
				}else{
					push[fieldCode] = parseFloat(value);
				}
			} else {
				push[fieldCode] = value;
			}
		}else{
			//ensure any number is recorded as a number
			if (TypeCheck.isNumber(value)) { // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side and underscore checks inner type, not actual content.
				push[fieldCode] = parseFloat(value);
			} else {
				push[fieldCode] = value;
			}
		}

		const updateSettings = {$set: set};
		if(_.isArray(push[fieldCode])){
			if(!data[fieldCode]){ // field does not exists, need to set the value in an array
				updateSettings.$set[fieldCode] = push[fieldCode];
			}else if(uniqueValueFlag === true){ // field exists and is should have unique value
				updateSettings.$addToSet = {$each: push};
			}else{   // field exists and unique value does not matter
				updateSettings.$push = {$each: push};
			}
		}else{
			if(!data[fieldCode]){ // field does not exists, need to set the value in an array
				updateSettings.$set[fieldCode] = [push[fieldCode]];
			}else if(uniqueValueFlag === true){ // field exists and is should have unique value
				updateSettings.$addToSet = push;
			}else{   // field exists and unique value does not matter
				updateSettings.$push = push;
			}
		}

		// console.log("client update #6", {thisNow: this});
		DataManager.getCollection(typeId).update({ _id: dataId }, updateSettings, (()=>{}));
	},
	removeData: function (callerId, userId, typeId, dataId, fieldCode, value) {
		SimLog.path({callerId, userId, typeId, dataId, fieldCode});
		check(typeId, Match.DocumentId);
		check(dataId, Match.DocumentId);
		check(fieldCode, String);
		check(value, Match.Any);

		if (!dataId) { throwError(5051, {collection: 'data.'+typeId, callId: 'e5051_10'}); }
		if (!fieldCode) { throwError(5052, {collection: 'data.'+typeId, callId: 'e5052_11'}); }

		const isDynamicField = !~dbSchema.DATA.Array.indexOf(fieldCode);

		const data = DataManager.getCollection(typeId).findOne({ _id: dataId });
			if(!data) throwError(5054, {collection: 'data.'+typeId, dataId: dataId, callId: 'e5054_12'});

		const dataType = Types.findOne({ _id: typeId });
		const types = dataType.sub;

		const splittedField = fieldCode.split(".");
		const i18nFieldCode = (splittedField.length >= 3 && splittedField[0] == "i18n" && splittedField.splice(2).join(".")) || null;

		if ((isDynamicField && 'data' == "data" && !(dataType && ~types.indexOf(fieldCode)))) { // security, has the fieldCode been tempered with?
			throwError(5055, {collection: 'data.'+typeId, fieldCode: fieldCode, callId: 'e5055_13'});
		}

		const set = {};
		const pull = {};

		if(dataType && dataType.as){
			const subType = Types.findOne({_id: fieldCode});
			// if field is a number-compatible, ensure number is a number (so that phone numbers in a text field starting as +33 or 06 don't get shortened
			if (TypeCheck.isNumber(value) && SystemFields.isNumericField(subType.as)) {
				const precision = subType.opts && subType.opts.step || SystemFields.getPrecision(subType.as);
				if(precision){
					const factor = 1/precision;
					pull[fieldCode] = Math.round(parseFloat(value)*factor)/factor;
				}else{
					pull[fieldCode] = parseFloat(value);
				}
			} else {
				pull[fieldCode] = value;
			}
		}else{
			//ensure any number is recorded as a number
			if (TypeCheck.isNumber(value)) { // https://github.com/jquery/jquery/blob/c869a1ef8a031342e817a2c063179a787ff57239/src/core.js#L214 , jquery not available on server side and underscore checks inner type, not actual content.
				pull[fieldCode] = parseFloat(value);
			} else {
				pull[fieldCode] = value;
			}
		}

		// console.log("client update #7", {thisNow: this});
		DataManager.getCollection(typeId).update({ _id: dataId }, { $set: set, $pull: pull }, (()=>{}));
	},
}
