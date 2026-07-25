import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';

import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { useModel } from '/imports/workspace/models/client/useModel.js';

import './useModelButton.html';



Template.useModelButton.events({
  "click .event_useModel": async function(event, template){
    stopEvent(event, template, this);
    const button = template.$(".event_useModel");
    const prevButtonContent = deactivatebutton(button);

    await useModel({workspace: template.data.workspace, app: template.data.app}, template.data.model);
    reactivatebutton(button, prevButtonContent);
  }
});
