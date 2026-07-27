import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Blaze } from 'meteor/blaze';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import getUniqueColor from '/imports/tools/uniqueColor.js';
import './fieldLockerTag.html';
import './fieldLockerTag.css';

// Field Locker Subscription Mutualizer
const FLSM = {
  subscription: null,
  sourcesRequests: [],
  lockList: [],
  readyMarkers: {},

  makeSubscriptionLimited: _.debounce(function(){
    // console.log("FLSM  RUN subscription");
    const allLockIds = [];
    Object.values(FLSM.sourcesRequests).forEach((d)=>{ d && _.isArray(d) && d.forEach((a)=>{ allLockIds.push(a)}); });
    const collatedLockIds = [... new Set(allLockIds)]; // ... new Set performs a uniq value selection and also sorts the values

    if(!_.isEqual(FLSM.lockList, collatedLockIds)){ // check if actual collated lock list has changed from last time instead of re-runing subscription each time
      FLSM.lockList = collatedLockIds; // keep track of last list of locks
      if(FLSM.subscription && FLSM.subscription.stop) { // if it existed before, clear previous subscription
        Object.keys(FLSM.sourcesRequests).forEach((sourceId) => {
          FLSM.readyMarkers[sourceId].set(false);
        });
        FLSM.subscription.stop();
        FLSM.subscription = null;
      }
      if(collatedLockIds && collatedLockIds.length > 0) FLSM.subscription = Meteor.subscribe('userLocks', collatedLockIds); // subscribe if there is any lock to subscribe to

      Tracker.autorun((computation)=>{
        // console.log("FLSM  Mutualized subscription run", FLSM.subscription && FLSM.subscription.ready());
        if(FLSM.subscription && FLSM.subscription.ready() || !FLSM.subscription){ // when ready or if there is nothing to be subscribed to
          // set all the reactive indicator to true;
          Object.keys(FLSM.sourcesRequests).forEach((sourceId) => {
            FLSM.readyMarkers[sourceId].set(true);
          });
          computation.stop(); // stop observing once ready
        }
      });

    }
  },1000),
  subscribe: (source, lockIds)=>{ // FLSM.subscribe(sourceId, lockIds)
    // console.log("FLSM subscribe when ready", source, lockIds);
    const sourceId = ((typeof source == 'string') && source) || ((source instanceof Blaze.TemplateInstance) && (source['_mutualizedUserLocksSubscription'] || (source['_mutualizedUserLocksSubscription'] = '_mutlLck_' + Random.id()))); // create or retrieve internal sourceId
    FLSM.sourcesRequests[sourceId] = (_.isEmpty(lockIds) && []) || (_.isArray(lockIds) && lockIds) || [lockIds]; // record the lockIds requested in sourceRequests

    Meteor.defer(()=>{// trigger the subscription at the end of the event loop
      FLSM.makeSubscriptionLimited();
      // console.log("FLSM  Mutualized subscription order", FLSM.sourcesRequests[sourceId]);
    });

    FLSM.readyMarkers[sourceId] = FLSM.readyMarkers[sourceId] || new ReactiveVar(false); // prepare ready() reactive source

    const handle = {
      ready: ()=>{ return FLSM.readyMarkers[sourceId].get() },
      stop: ()=>{
        FLSM.sourcesRequests[sourceId] = null;
        Meteor.defer(()=>{// trigger the subscription at the end of the event loop
          FLSM.makeSubscriptionLimited();
          // console.log("FLSM  Mutualized subscription order", FLSM.sourcesRequests[sourceId]);
        });
      },
      mutualizedLockSubscriptionId: sourceId
    };
    if(source instanceof Blaze.TemplateInstance){
      // console.log("equipying onViewDestroyed", source);
      source.view.onViewDestroyed(()=>{
        // console.log("subscription stopped through onViewDestroyed", handle);
        handle.stop();
      });
    }
    return handle;
  },
  unsubscribe: (source)=>{ // FLSM.unsubscribe(sourceId)
    const sourceId = ((typeof source == 'string') && source) || ((source instanceof Blaze.TemplateInstance) && (source['_mutualizedUserLocksSubscription']));
    delete FLSM.sourcesRequests[sourceId];
    Meteor.defer(()=>{// trigger the subscription at the end of the event loop
      FLSM.makeSubscriptionLimited();
      // console.log("FLSM  Mutualized subscription order", FLSM.sourcesRequests[sourceId]);
    });
  }
};


// {{#let fieldId=(concat 'wsName_' workspace._id)}}
//   <label for="{{fieldId}}">{{Locale.translate 'ws_workspace_name'}} {{> tooltip tip=(Locale.translate 'ws_workspace_name_tooltip')}}</label>
//   {{> fieldLockerTag fieldId=fieldId}}
//   <input id="{{fieldId}}" name="{{fieldId}}"
//     type="text" class="form-control event_changeWorkspaceName"
//     value="{{throttleLockValue fieldId workspace.name}}" maxlength="150" readonly="{{#if EditLocks.isLocked fieldId}}readonly{{/if}}">
// {{/let}}
Template.fieldLockerTag.onCreated(function(){
  const template = this;
  template.autorun(()=>{
    const context = Template.currentData();
    if(context.fieldId){
      // template.lockSubscription = template.subscribe("userLocks", context.fieldId); // subscribe to the posts publication
      template.lockSubscription = FLSM.subscribe(template, context.fieldId);
    }else{
      console.warn("userLocks fieldId null", context);
    }
  });
});

Template.fieldLockerTag.helpers({
  getLock: (fieldId)=>{
    return EditLocks.findOne({inputId: fieldId});
  },
  // console.log("ADD TAGS", getUniqueColor(lock.userId, 'editLock'), Locale.translate('locker_is_editing', { user_name: lock.userName}));
});

// Template.fieldLockerTag.events({
//   'click .event_': function(event, template){
//     stopEvent(event, template, this);
//
//   }
// });


//
// const elements = template.$('.user Lockable');
// elements.each((index, inputElement)=>{
//
//   const inputId = inputElement && inputElement.id;
//
//   if(inputId){
//     if(!template.lockableFields){
//       template.lockableFields = new ReactiveVar([]);
//       template.lockedFields = [];
//       template.lockedElements = {};
//       template.autorun(() => {
//         // const reactOnSub = template.lockSubscription.ready();
//         const locks = EditLocks.find(); //{inputId: {$in: template.lockableFields.get()}}
//         // console.log("update locks", template.lockableFields.get(), locks.fetch());
//         const currentLockedFields = locks.map(lock => lock.inputId);
//         const oldLockedFields = _.difference(template.lockedFields, currentLockedFields);
//         const newLockedFields = _.difference(currentLockedFields, template.lockedFields) || [];
//         EditLocks.find({inputId: {$in: newLockedFields}}).forEach((lock)=>{
//           Meteor.defer(()=>{
//             const element = template.$('#'+lock.inputId);
//
//             //HERE WAS TAG
//
//             // backup attribute just in case
//             element.attr('data-original-readonly', element.attr('readonly') || '');
//
//             if(lock.connectionId != Meteor.connection._lastSessionId){
//               element.attr('readonly', 'readonly');
//             }
//             template.lockedElements[lock.inputId] = element;
//           });
//         });
//
//         oldLockedFields.forEach((elementId) => {
//           Meteor.defer(()=>{
//             console.log("removeElement", {isDestroyed: template.view.isDestroyed, template, elementId});
//             const element = (!template.view.isDestroyed && template.$('#'+elementId)) || $('#'+elementId);
//             if(element){
//               element.attr('data-toggle', null).attr('data-content', null).attr('readonly', null);
//               element.attr('readonly', element.attr('data-original-readonly') || null);
//             }
//             delete template.lockedElements[elementId];
//           });
//         });
//
//         template.lockedFields = currentLockedFields;
//       });
//     }
//
//     // console.log("registerUserLock", inputId);
//     template.lockableFields.set(_.union(template.lockableFields.get(), [inputId]));
//   }
// });
//
// // reset locakable when the route changes without losing focus because of side mouse buttons navigation in history, for example
// if(elements.length > 0 && !template.lockableFields){
//   template.autorun(()=>{
//     Router.watchPathChange();
//     template.lockableFields.set([]);
//   });
// }
