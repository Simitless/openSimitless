// based on https://github.com/icirellik/alphaplusplus/blob/master/index.js


//Order is 0-9A-Za-z

function nextCharacterCode(char) {
  if (char === '9') { // after 9 is a
    return 'A'.charCodeAt(0);
  } else if (char === 'Z') {
    return 'a'.charCodeAt(0);
  } else if (char === 'z') {
    return '0'.charCodeAt(0);
  } else {
    return char.charCodeAt(0) + 1;
  }
}

//Order is 0-9A-Z (no lower case)
function nextUpperCharacterCode(char) {
  const uchar = (''+char).toUpperCase();
  if (uchar === '9') { // after 9 is A
    return 'A'.charCodeAt(0);
  } else if (char === 'Z') {
    return '0'.charCodeAt(0);
  } else {
    return char.charCodeAt(0) + 1;
  }
}


//import { alphaIncrement } from '/imports/tools/alphaIncrement.js';
export function alphaIncrement(id, upperCaseOnly=false){
  let carry = !(id && id.length > 0);
  const nextId = id && id.length > 0 && id.replace(/[ \t\n]/g, '').split('').reverse().map((char, index) => {
    let charCode;
    if (index === 0) {
      charCode = upperCaseOnly? nextUpperCharacterCode(char) : nextCharacterCode(char);
      carry = (char === (upperCaseOnly?'Z':'z'));
    } else {
      charCode = (carry)? (upperCaseOnly? nextUpperCharacterCode(char) : nextCharacterCode(char)) : char.charCodeAt(0);
      carry = (carry && (char === (upperCaseOnly?'Z':'z')));
    }

    return String.fromCharCode(charCode);
  }).reverse().join('') || '';

  const result = (carry)? `a${nextId}` : nextId;
  // console.log("alphaIncrement", {upperCaseOnly}, id, result);
  return result;
}
