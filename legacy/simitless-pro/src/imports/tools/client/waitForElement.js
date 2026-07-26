import { Meteor } from 'meteor/meteor';

export default async function waitForElement(querySelector, polling = 500){
  // check and wait for element !!!!!!!!!!!!!!! BY POLLING !!!!!!!!!!!!! default is 500ms
  while(!document.querySelector(querySelector)) {
    await new Promise((resolve)=>Meteor.setTimeout(resolve, polling)); // polling is a bit of a dirty trick
  }
}
