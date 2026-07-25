// based on https://github.com/peerlibrary/meteor-check-extension/
 // import {check, Match} from '/imports/security/extendCheck.js';
import { check, Match } from 'meteor/check';

var  __indexOf = [].indexOf || function(item) { for (var i = 0, l = this.length; i < l; i++) { if (i in this && this[i] === item) return i; } return -1; };
const UNMISTAKABLE_CHARS = '23456789ABCDEFGHJKLMNPQRSTWXYZabcdefghijkmnopqrstuvwxyz';
const INVALID_ID_CHARS_REGEX = new RegExp("[^" + UNMISTAKABLE_CHARS + "]");
const INVALID_SHA256_CHARS_REGEX = new RegExp('[^a-f0-9]');
const EMAIL_REGEX = /^(([^<>()[\]\\.,;:\s@\"]+(\.[^<>()[\]\\.,;:\s@\"]+)*)|(\".+\"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;

Match.PositiveNumber = Match.Where(function(x) {
  check(x, Number);
  return x > 0;
});

Match.NonEmptyString = Match.Where(function(x) {
  check(x, String);
  return x.trim().length > 0;
});

Match.DocumentId = Match.Where(function(x) {
  check(x, String);
  check(x, Match.Where(function(y) {
    return y.length === 17;
  }));
  return !INVALID_ID_CHARS_REGEX.test(x);
});

Match.ObjectWithOnlyStrings = Match.Where(function(x) {
  var key, value, _results;
  check(x, Object);
  _results = [];
  for (key in x) {
    value = x[key];
    check(key, String);
    _results.push(check(value, String));
  }
  return _results;
});

Match.Enumeration = function(pattern, enumeration) {
  var values;
  values = _.values(enumeration);
  return Match.Where(function(a) {
    check(a, pattern);
    return __indexOf.call(values, a) >= 0;
  });
};

Match.SHA256String = Match.Where(function(x) {
  check(x, String);
  check(x, Match.Where(function(y) {
    return y.length === 64;
  }));
  return !INVALID_SHA256_CHARS_REGEX.test(x);
});

Match.EMail = Match.Where(function(x) {
  check(x, Match.NonEmptyString);
  return EMAIL_REGEX.test(x);
});

Match.OptionalOrNull = function(pattern) {
  return Match.Optional(Match.OneOf(pattern, null, void 0));
};

Match.RegexString = function(regex) {
  return Match.Where(function(x) {
    return regex.test(x);
  });
};

export {check, Match};
