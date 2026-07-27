import entities from "entities"; //https://www.npmjs.com/package/entities

// import { encodeHtmlEntities, decodeHtmlEntities } from '/imports/tools/htmlentities.js';

// based on https://ourcodeworld.com/articles/read/188/encode-and-decode-html-entities-using-pure-javascript

/**
 * Converts a string to its html characters completely.
 *
 * @param {String} str String with unescaped HTML characters
 **/
export function encodeHtmlEntities(str) {
	return entities.encodeHTML(str)
	// const buf = [];
	//
	// for (var i=str.length-1;i>=0;i--) {
	// 	buf.unshift(['&#', str[i].charCodeAt(), ';'].join(''));
	// }
	//
	// return buf.join('');
};

/**
 * Converts an html characterSet into its original character.
 *
 * @param {String} str htmlSet entities
 **/
export function decodeHtmlEntities(str) {
	return entities.decodeHTML(str);
	// return str && _.isString(str) && str.replace(/&#(\d+);/g, function(match, dec) {
	// 	return String.fromCharCode(dec);
	// });
};
