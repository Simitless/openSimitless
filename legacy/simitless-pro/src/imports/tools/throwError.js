import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';

export default function throwError(errorCode, details){ //
  // console.error(errorCode, Locale.translate('error_'+errorCode, details), details);
  throw new Meteor.Error(errorCode, Locale.translate('error_'+errorCode, details), details);
}
