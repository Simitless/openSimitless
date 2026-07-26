import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import Users from '/imports/tools/users.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import { SimLog } from '/imports/tools/simlog.js';
// import { scrollTo } from '/imports/tools/client/scroll.js';
import './infoCollectBot.html';
import './chatWindow.css';
import '/imports/style/delay.css';

// function scrollChat(){
//   let container = $('.msg_container_base');
//   if(container && container[0] && container[0].scrollHeight)
//     container.scrollTop(container[0].scrollHeight);
// }

// Template.infoCollectBot.helpers({
//
// });


Template.infoCollectBot.events({
	'submit .event_submitName': function (event, template) {
		stopEvent(event, template, this);

    Meteor.callWithLock("updateUserName", event.target.userName.value, processErrorLoc(221));

		// if(!error){
		//   Meteor.setTimeout(function(){
		//     SimLog.timeout(24);
		//     Meteor.callWithLock("doneInfoBot");
		//   }, 2000);
		// }
	},
});

Template.infoCollectBot.onRendered(function () {
  // scrollChat();
  this.$("input.target_nameTextField").focus();
});
