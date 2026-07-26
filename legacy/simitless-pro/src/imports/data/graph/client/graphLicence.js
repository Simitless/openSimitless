import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { Types } from '/imports/database/collections/types.js';
import '/imports/app/licence/client/blazeLicenceHelpers.js';
import './graphLicence.html';

//console.log("LOAD graphLicence.js");

Template.graphLicence.events({
	'click .event_explainCopyright': async function(event, template){
		stopEvent(event, template, this);
		let copyMentions = "<h4>"+Locale.translate('licence_for_graph', {title: template.data.graph.title || ""})+"</h4>";
		if(template.data.series && template.data.series.length > 0){
			for (let i = 0; i < template.data.series.length; i++) {
				SimLog.findIn(_.values(template.data.series[i].src));
				const types = Types.find({_id: {$in: _.values(template.data.series[i].src)}}).fetch();
				if(types && types.length){
					const type = types[j];
					for (let j = 0; j < types.length; j++) {
						if(type.licence){
							copyMentions += "<h6><small>"+Locale.translate('licence_data_type')+"</small> " + Locale.field(type, 'name', template.data.app) + "</h6> <p>" + Locale.translate('licence_code_'+type.licence+'_image') + " " + Locale.translate('licence_code_'+type.licence+'_text') + "</p>";
						}
					}
				}
			}
		}
		if(template.data.app.licence){
			copyMentions += "<h6><small>"+Locale.translate('licence_for_app')+"</small> " + Locale.field(template.data.app, 'name', template.data.app) + "</h6><p>" + Locale.translate('licence_code_'+template.data.app.licence+'_image') + " " + Locale.translate('licence_code_'+template.data.app.licence+'_text') + "</p><br>";
		}

		const { bootbox } = await import('/imports/tools/client/bootbox.js');
		bootbox.dialog({
			message: copyMentions,
			backdrop: undefined,
			onEscape: true,
			size: "medium"
		});
	}
});
