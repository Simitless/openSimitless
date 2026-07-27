
// import { buildRefUrl } from '/imports/user/client/utils/buildRefUrl.js';
export function buildRefUrl(refcode, lang){
  return document.location.origin+((!lang || lang.startsWith('/'))?'':'/')+lang+'/?ref='+refcode;
}
