import { Template } from 'meteor/templating';

// import checkIfInputType from '/imports/data/input/client/tools/checkDateTimeInput.js';
// inspired from https://stackoverflow.com/questions/10193294/how-can-i-tell-if-a-browser-supports-input-type-date

export default function checkIfInputType(type) { // date or time or datetime??
  const input = document.createElement('input');
  input.setAttribute('type',type);
  const notAGoodValue = 'not-a-good-value';
  input.setAttribute('value', notAGoodValue);
  return (input.type == type && input.value !== notAGoodValue);
}


Template.registerHelper("checkIfInputType", checkIfInputType);
