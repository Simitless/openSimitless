import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Workflows, WorkflowSteps, WorkflowRun } from '/imports/database/collections/workflows.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { CalculationHistory } from '/imports/database/collections/calcHistory.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publish("calculation.history", function(typeId){
	SimLog.publish(this, {typeId});
	check(typeId, Match.DocumentId);

	try{
		SystemRoles.checkHasRight('view', 'data', typeId, this.userId, 445);
		// console.log("calculation.history", CalculationHistory.find({typeId}, {sort: {retain: 1}, limit: 100}).fetch());
		return CalculationHistory.find({typeId}, {sort: {retain: 1}, limit: 100});
	}catch(error){
		SimLog.catch(error);
		this.ready();
	}
});
