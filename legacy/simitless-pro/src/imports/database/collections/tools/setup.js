// import setupCollection from './tools/setup.js';

export default function setupCollection(collection){
  console.log("Setup collection allow/deny", collection._name);
  // collection.allow({ insert() { return false; }, update() { return false; }, remove() { return false; }});
  collection.deny({ insert() { return true; }, update() { return true; }, remove() { return true; }});
}
