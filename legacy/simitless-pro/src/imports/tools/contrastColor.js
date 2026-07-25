import { Meteor } from 'meteor/meteor';
import Chromath from 'chromath';

// import { getContrastYIQ, isDarkColor, isLightColor } from '/imports/tools/contrastColor.js';
// based on https://24ways.org/2010/calculating-color-contrast/
// Calculating Color Contrast, Brian SudaBrian Suda, 24 December 2010

export function getContrastYIQ(color){
	return (isLightColor(color)) ? 'black' : 'white';
}

export function isLightColor(color){
	const hexcolor = new Chromath(color).toHexString().replace('#','');
	var r = parseInt(hexcolor.substr(0,2),16);
	var g = parseInt(hexcolor.substr(2,2),16);
	var b = parseInt(hexcolor.substr(4,2),16);
	var yiq = ((r*299)+(g*587)+(b*114))/1000;
	return yiq >= 175; //256 //125
}

export function isDarkColor(color){
	return !isLightColor;
}



if(Meteor.isClient){
	import { Template } from 'meteor/templating';
	Template.registerHelper("getContrastYIQ", getContrastYIQ);
	Template.registerHelper("isLightColor", getContrastYIQ);

	Template.registerHelper("colorDarken", function(color, ratio){
	  return Chromath.darken(color, ratio).toHexString();
	});

}
