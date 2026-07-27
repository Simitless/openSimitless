import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { FieldEvents } from '../fieldsEvents.js';
import { Types } from '/imports/database/collections/types.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './textblock.html'
import '/imports/style/textOverflow.css';

// import autogrow from "autogrow";

Template.data_textblock.events({
  "focus/blur/change/input .event_dataValue": throttleInput(FieldEvents.updatdataFieldEventMap_fn, {bufferTime: 10000, focus: lockField, blur: unlockField}),
  'click .event_openDataDetailsPopup': function(event, template){
    stopEvent(event, template, this);
    const type = Types.findOne({_id: template.data.parent.typeId});
    goToEditRecord({
      app: template.data.app,
      type,
      dataId: template.data.parent._id,
      mode: Router.getQueryParam('mode') || (type && type.popMode) || 'view',
      tab: template.data.type.tab? template.data.type._id: null,
      pos: `dataitem_${template.data.parent._id}_${template.data.type._id}`
    });
  },
});

Template.edit_textblock.events({
  "focus/blur/change/input .event_typeDefaultValue": throttleInput(FieldEvents.updateDefaultValueEventMap_fn, {focus: lockField, blur: unlockField})
});

Template.search_textblock.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});


Template.settings_textblock.events({
  'focus/blur/change/input .event_setBlockH': throttleInput(function setBlockH(event, template){
    stopEvent(event, template, this);
    if(!template.data.type.opts || (template.data.type.opts && (template.data.type.opts.blockH != event.target.value))){
      Meteor.callWithLock("updateSetting", "type", template.data.type._id, "opts.blockH", event.target.value, processErrorLoc(614));
    }
  }, {focus: lockField, blur: unlockField}),
});
