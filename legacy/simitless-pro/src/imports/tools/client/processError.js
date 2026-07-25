import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Session } from 'meteor/session';


export function processError(error, locId, {noToast = false, confirm = false} = {}) { //import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
	if(error){
		Monti.trackError(error);
		if(
				(	error.details && typeof error.details == 'string'
					&& !error.details.startsWith('Uncaught EvalError:')
					&& !error.details.startsWith('Uncaught SyntaxError:')
					// && error.details != "Uncaught SyntaxError: Unexpected token < in JSON at position 1"
					&& !error.details.startsWith('Uncaught ReferenceError: Meteor')
				) || !error.details
			){ // ignore repetitive meteor comunication error
			console.error("An error occured, parsing for reporting", error, locId);
			if(!noToast){
				if (error.reason == "Match failed") {
					import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
						toastr.error(Locale.translate('error_5170'));
					});
				}else if( error.details == "INVALID_STATE_ERR"){
					console.log("SOCKSJS error", error);
				}else{
					if(error){ //&& !((error.details && typeof error.details == "string" && error.details.startsWith('Uncaught')) || (error.reason && typeof error.reason == "string" && error.reason.startsWith('Uncaught')))
						console.log("TOAST", error.reason, error.details);
						// TODO unless coming from "window.onError" in the stack trace
						if(Meteor.isDevelopment || error.error != 424){
							import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
								toastr.error(error.reason, error.details); // || Locale.translate('error_5180')
							});
						}
					}
				}
			}

			const appState = {
				url: (window)? window.location.href: "",
				routeName: Router.getRouteName(),
				loc: locId,
				error: error,
				logHistory: Meteor.isClient && JSON.stringify(console.logHistory) || undefined,
				stack: new Error().stack,
			};

			if (arguments && arguments.callee && arguments.callee.caller)
			appState.caller = arguments.callee.caller.name || arguments.callee.caller.name.toString();

			for (let key in Session.keys) {
				appState[s.replaceAll(key, "[\\.:]","_")] = Session.keys[key];
			}
			if(!noToast){
				Meteor.callWithLock("logError", error, appState, function (errorLoging) {
					if (errorLoging) {
						import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
							toastr.error(Locale.translate('error_5171'));
							console.error("error reporting error", errorLoging);
						});
					}
				});
			}
		}
		// else{
		// 	console.log("Meteor com: ", locId, error);
		// }
	}else if(confirm){
		import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
			toastr.success(Locale.translate('done'));
		});
	}

	// else if(Meteor.isDevelopment){
	// 	console.log("Check", locId, "-> no error");
	// }
	return error;
};

// generates a function that calls processError with an ID
export function processErrorLoc(locId, options){ // import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
	return function(error){
		return processError(error, locId, options);
	}
}
