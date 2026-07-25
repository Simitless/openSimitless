// to prevent special chars from crashing searches, inspired from https://stackoverflow.com/questions/3561493/is-there-a-regexp-escape-function-in-javascript


export const specialChars = /[-\/\\^$*+?.()|[\]{}]/g;

export function escapeRegExp(regExpString) {  //import { escapeRegExp } from '/imports/tools/escapeRegexp.js';
    return regExpString.replace(specialChars, '\\$&');
};
