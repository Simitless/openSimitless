import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { PositionTrackingCentrale } from '/imports/tools/client/trackingCentrale/';
import Confirmation from '/imports/tools/client/confirmation/';

import './positionTrackingButton.html';
import './positionTrackingButton.css';
import '/imports/style/glowingButton.css';

Template.positionTrackingButton.events({
  'click .event_openTrackingRecord': function(event, template){
    stopEvent(event, template, this);
    PositionTrackingCentrale.reopenRecord();
  },
  'click .event_stopTracking': function(event, template){
    stopEvent(event, template, this);
    PositionTrackingCentrale.stopTracker();
  },
  'click .event_stopTrackingConfirm': function(event, template){
    stopEvent(event, template, this);
    new Confirmation({
      message: Locale.translate('data_field_stop_confirm'),
      title: Locale.translate('data_field_stop_yes'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('data_field_stop_yes'),
      success: false // whether the button should be green or red
    }, function (result) {
      if (result) {
        PositionTrackingCentrale.stopTracker();
      }
    });
  },
});
