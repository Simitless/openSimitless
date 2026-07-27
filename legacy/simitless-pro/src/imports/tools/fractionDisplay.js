// import fc from 'fraction-calculator';
import { Template } from 'meteor/templating';

// import {displayFraction} from '/imports/tools/fractionDisplay.js';


const gcd = function gcd(a,b){
  if (isNaN(a) || isNaN(b)) return NaN;
  else return b ? gcd(b, a%b) : a;
};

function reduce(numerator,denominator){
  const gcdVal = gcd(numerator,denominator);
  return [numerator/gcdVal, denominator/gcdVal];
}

function displayFraction(numerator,denominator){
 const reduced = reduce(numerator,denominator);

 return ((reduced[0] == reduced[1]) && "1") || (reduced[0]+'/'+reduced[1]);
}

Template.registerHelper('displayFraction', displayFraction);

export {displayFraction};
