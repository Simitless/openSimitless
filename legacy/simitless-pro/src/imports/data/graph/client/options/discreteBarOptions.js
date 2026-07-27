import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import '/imports/tools/fieldLocker/client/fieldLockerTag.js';
// import 'bootstrap-colorpicker';
// import '../../../node_modules/bootstrap-colorpicker/dist/css/bootstap-colorpicker.min.css';
import './discreteBarOptions.html';

Template.discreteBarOptTmp.events({
	"focus/blur/change/input .event_rotateLabels": throttleInput(function rotateLabels(event, template) {
		stopEvent(event, template, this);
		const options = template.data.graph.specificOptions || {};

		options.rotateLabels = event.currentTarget.value;
		Meteor.callWithLock("updateSetting", "graph", template.data.graph._id, "specificOptions", options, processErrorLoc(95));
	}, {focus: lockField, blur: unlockField}),
	"click .event_showValues"(event, template) {
		stopEvent(event, template, this);
		const options = Template.currentData().graph.specificOptions || {};

		options.showValues = event.currentTarget.checked;
		Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(96));
	},
	"click .event_showValues"(event, template) {
		stopEvent(event, template, this);
		const options = Template.currentData().graph.specificOptions || {};

		options.showValues = event.currentTarget.checked;
		Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(97));
	},
	"click .event_staggerLabels"(event, template) {
		stopEvent(event, template, this);
		const options = Template.currentData().graph.specificOptions || {};

		options.staggerLabels = event.currentTarget.checked;
		Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(98));
	},
	"click .event_wrapLabels"(event, template) {
		stopEvent(event, template, this);
		const options = Template.currentData().graph.specificOptions || {};

		options.wrapLabels = event.currentTarget.checked;
		Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(99));
	},
	"click .event_showXAxis"(event, template) {
		stopEvent(event, template, this);
		const options = Template.currentData().graph.specificOptions || {};

		options.showXAxis = event.currentTarget.checked;
		Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(100));
	},
	"click .event_showYAxis"(event, template) {
		stopEvent(event, template, this);
		const options = Template.currentData().graph.specificOptions || {};

		options.showYAxis = event.currentTarget.checked;
		Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(101));
	},
	//"click .event_useColors"(event, template) {
	//	stopEvent(event, template, this);
	//	const options = Template.currentData().graph.specificOptions || {};

	//	options.useColors = event.currentTarget.checked;
	//	Meteor.callWithLock("updateSetting", "graph", Template.currentData().graph._id, "specificOptions", options, processErrorLoc(102));
	//}
});
