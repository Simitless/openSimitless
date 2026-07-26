import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { CalcTools } from './calculations.js';
import './calcExplain.html';


Template.calcExplain.events({
	'click .event_explainCalc': async function(event, template){
		stopEvent(event, template, this);
		const message = CalcTools.explainCalc(template.data.type);
		if(message){
			const { bootbox } = await import('/imports/tools/client/bootbox.js');
			bootbox.dialog({
				message,
				backdrop: undefined,
				onEscape: true,
				size: "medium"
			});
		}
	}
});
