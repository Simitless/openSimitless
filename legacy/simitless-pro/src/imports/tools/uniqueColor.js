import Chromath from 'chromath';
import { Template } from 'meteor/templating';

// locks color themes:
// https://coolors.co/f09547-6e2143-4e6e5d-383f51-1e3231
/////// Temporary more https://coolors.co/384f51-536d4d-6d2064-ef6f47-294432
const baseColors = ["#383f51","#4e6e5d","#6e2143","#f09547","#1e3231","#384f51","#536d4d","#6d2064","#ef6f47","#294432"];

const hashesColor = {};

// import getUniqueColor from '/imports/tools/uniqueColor.js';
export default function getUniqueColor(hashValue, context = 'default'){
  check(context, String);
  const hash = _.isString(hashValue) && hashValue || 'none';


  if(!hashesColor[context]) hashesColor[context] = {};

  if(hashesColor[context][hash]){
    return hashesColor[context][hash];
  }else{
    const nextColorIndex = _.keys(hashesColor[context]).length ;
    const color = Chromath.darken(baseColors[nextColorIndex%(baseColors.length)], 0.1 * (parseInt(nextColorIndex / baseColors.length))).toHexString();
    hashesColor[context][hash] = color;
    return color;
  }
}


Template.registerHelper("getUniqueColor", function(hashValue, context){
  return getUniqueColor(hashValue, context);
});

// Chromath.darken(color, 0.1).toHexString();
