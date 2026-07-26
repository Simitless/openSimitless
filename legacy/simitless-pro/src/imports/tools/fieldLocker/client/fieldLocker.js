import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { EditLocks } from '/imports/database/collections/editlocks.js';

// import { lockField, unlockField } from '/imports/tools/fieldLocker/client/fieldLocker.js';


export function lockField(event, template){ // on focus
  // console.log("lock Field", event, event.currentTarget);
  Meteor.callWithLock('lockField', event && event.currentTarget && event.currentTarget.id);
}

export function unlockField(event, template){ // on blur
  // console.log("unlock Field", event, event.currentTarget);
  Meteor.callWithLock('unlockField', event && event.currentTarget && event.currentTarget.id);
}


/* <div class="wrapLock">
  <span class="lockerName">
    <i class="far fa-lock" aria-hidden="true"></i> NAME USER
  </span>
  input readonly="readonly"
</div> */
