import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import '../file/file.js';
import './audio.html';

Template.search_audio.events({
  "change .event_searchValue": FieldEvents.updateSearchFieldEvents_fn,
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});
