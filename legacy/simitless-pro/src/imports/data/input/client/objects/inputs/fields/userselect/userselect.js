import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { FilterTools } from '/imports/data/input/filterTools.js';
import sortable from 'jquery-ui-sortable';
import { FieldEvents } from '../fieldsEvents.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import Confirmation from '/imports/tools/client/confirmation/';
import {onCreateUserListingSubscribe, onDestroyedUserListingSubscribe} from '/imports/data/input/client/objects/inputs/fields/userselect/userListMultiplexSubscriptions.js';
import './userselect.html';

//console.log("LOAD userselect.js");

Template.data_userselect.onCreated(onCreateUserListingSubscribe);
Template.edit_userselect.onCreated(onCreateUserListingSubscribe);
Template.search_userselect.onCreated(onCreateUserListingSubscribe);

Template.data_userselect.onDestroyed(onDestroyedUserListingSubscribe);
Template.edit_userselect.onDestroyed(onDestroyedUserListingSubscribe);
Template.search_userselect.onDestroyed(onDestroyedUserListingSubscribe);

function getListOfAppUsers(appId){
  return SystemRoles.findUsersInRole('app-view', appId).fetch();
}

Template.data_userselect.helpers({getListOfAppUsers});
Template.edit_userselect.helpers({getListOfAppUsers});
Template.search_userselect.helpers({getListOfAppUsers});

Template.data_userselect.events({"change .event_dataValue": FieldEvents.updatdataFieldEventMap_fn});
Template.edit_userselect.events({"change/click .event_typeDefaultValue": FieldEvents.updateDefaultValueEventMap_fn});
Template.search_userselect.events({"change .event_searchValue": FieldEvents.updateSearchFieldEvents_fn});
