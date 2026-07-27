import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { FieldEvents } from '../fieldsEvents.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import '../file/file.js';
import './image.html';

Template.search_image.events({
  "focus/blur/change/input .event_searchValue": throttleInput(FieldEvents.updateSearchFieldEvents_fn)
});
