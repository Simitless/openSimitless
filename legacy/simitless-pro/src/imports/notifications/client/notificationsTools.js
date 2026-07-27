import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import {check, Match} from '/imports/security/extendCheck.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';

﻿export const NotificationsLib = {
	status: {
		critical: ["danger", "warning"],
		info: ["info", "primary", "primarySimitless"],
		success: ["success"],
		read: ["dark"]
	},
	replyLimit: 1500,
	getPrioritys(readable) {
		check(readable, Match.Maybe(Boolean));
		let array = [];
		for (let key in NotificationsLib.status)
			if (readable) {
				if (key !== "read")
					array.push(key.charAt(0).toUpperCase() + key.slice(1));
			} else {
				if (key !== "read")
					array.push(key);
			}
		return array;
	},
	getReadFilters() {
		return ["read", "unread", "both"];
	},
	getSentFilters() {
		return ["sent", "received", "both"];
	},
	getStatusNames(readable) {
		check(readable, Match.Maybe(Boolean));
		let array = [];
		for (let key in NotificationsLib.status)
			if (readable)
				array.push(key.charAt(0).toUpperCase() + key.slice(1));
			else
				array.push(key);
		return array;
	},
	findStatus(value, readable) {
		check(value, Match.OneOf(String, Array));
		check(readable, Match.Maybe(Boolean));
		if (typeof value === "string")
			for (let key in NotificationsLib.status)
				if (NotificationsLib.status[key].indexOf(value.toLowerCase()) !== -1 || key === value)
					if (readable)
						return key.charAt(0).toUpperCase() + key.slice(1);
					else
						return key;
		if (value.constructor === Array) {
			let resultArr = [];
			for (let i = 0; i < value.length; i++)
				for (let key in NotificationsLib.status)
					if (NotificationsLib.status[key].indexOf(value[i].toLowerCase()) !== -1 || key === value[i])
						if (readable)
							resultArr.push(key);
						else
							resultArr.push(key.charAt(0).toUpperCase() + key.slice(1));
		}
		return null;
	},
	checkIfRecipientExists(currentTarget, t, bootbox, returnid) { //check if the username the notification is for, exists or not //3rd argument true = only for bootbox  false = everywhere
		check(bootbox, Match.Maybe(Boolean));
		check(returnid, Match.Maybe(Boolean));
		return new Promise((resolve, reject) => {
			const inputBox = currentTarget; // we get the current input field
			Meteor.call("queryUsername", { value: inputBox.value, returnid: returnid }, (error, result) => { //We call a method to check if the user exists or not
				if (!processError(error,223)) {
					if (!bootbox)
						resolve(result);
					const submitButton = t.find(".event_submitNotification");
					if (result) { //if user exists, show green
						inputBox.parentNode.classList.remove("is-invalid");
						inputBox.parentNode.classList.add("is-valid");
						inputBox.parentNode.getElementsByTagName("label")[0].innerHTML = Locale.translate('notif_recipient_label');
						t.usernameCheck.set(true);
						if (t.currentCharCount.get() > 0 && t.currentCharCount.get() <= t.replyLimit.get())
							submitButton.disabled = false;
						resolve(result);
					} else { // if not, show red
						inputBox.parentNode.classList.remove("is-valid");
						inputBox.parentNode.classList.add("is-invalid");
						inputBox.parentNode.getElementsByTagName("label")[0].innerHTML = Locale.translate('notif_recipient_does_not_exist_label');
						t.usernameCheck.set(false);
						submitButton.disabled = true;
						resolve(result);
					}
				} else {
					reject(false);
				}
			});
		});
	},
	messageCheck(currentTarget, t) { //check if the user input some message into a notification textarea
		let currEle = currentTarget;
		let submitButton = t.find(".event_submitNotification");
		if (currEle.value.length <= 0) {
			currEle.parentNode.classList.remove("is-valid");
			currEle.parentNode.classList.add("is-invalid");
			submitButton.disabled = true;
			t.currentCharCount.set(currEle.value.length);
			return false;
		} else {
			currEle.parentNode.classList.remove("is-invalid");
			currEle.parentNode.classList.add("is-valid");
			if (t.usernameCheck.get())
				submitButton.disabled = false;
			t.currentCharCount.set(currEle.value.length);
			return true;
		}
	}
};
