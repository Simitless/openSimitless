import { Template } from 'meteor/templating';
import { FilterTools } from '/imports/data/input/filterTools.js';
import './filterExplain.html';

Template.filterExplain.events({
	'click .event_explainConstraints': async function(event, template){
		stopEvent(event, template, this);
		const { bootbox } = await import('/imports/tools/client/bootbox.js');
		bootbox.dialog({
			message: FilterTools.explainConstraints(template.data.type),
			backdrop: undefined,
			onEscape: true,
			size: "medium"
		});
	}
});
