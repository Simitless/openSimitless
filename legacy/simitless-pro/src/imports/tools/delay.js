import { Meteor } from 'meteor/meteor';

// import delay from '/imports/tools/delay.js';
// const { default: delay } = await import ('/imports/tools/delay.js');
export default function delay(ms){
  return new Promise((response) => { Meteor.setTimeout(response, ms)})
}; // not a timeout as it cannot be canceled
