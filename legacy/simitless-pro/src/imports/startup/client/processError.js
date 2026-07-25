import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Session } from 'meteor/session';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';

window.onerror = function (errorMsg, url, lineNumber, column, errorObj) {
	processError(
		_.extend(new Meteor.Error(424, Locale.translate('error_5140'), errorMsg), errorObj,
			 {appState: {error: errorMsg, url: url, line:lineNumber, column: column, errorObj: errorObj}})
	)
};
