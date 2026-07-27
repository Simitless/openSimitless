/*
 * This little library allows limiting the firing of events when triggered with keyup or input
 * but it returns directly when focus, blur or change events are triggered
 */

import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';

export const focused = new ReactiveVar(); // record the event selector of the currently focused input to deactivate its update

export let valueWhenFocused = null;
export let focusedValueSet = false;

export function throttleInput(func, {
                                      bufferTime = 1000, // by default avoid repeting event calls within 1s by debouncing. (Wait for event to stop coming before calling once.)
                                      focus = null, // typically for locking field
                                      blur = null,  // typically for unlocking
                                      processChangeAsInput = false, // treats the change event as an input event. useful mostly for date and time fields
                                      jqueryvalueField = null, // checks with jquery that the field still exists and that the template holding it has not been destroyed yet before calling. Avoids phantom events that reset the value if a blur was not called
                                    } = {}){
  let handle = null;

  return function throttledEvent(event, template){
    event.stopImmediatePropagation();
    event.preventDefault();
    event.stopPropagation();
    // console.log("throttleEvent", event.handleObj.origType, event.target && event.target.id || event.handleObj.selector, event);
    const context = this;
    const eventHandle = event.handleObj;

    if(handle){ // clear any previous call to function as it may be done now instead
      // console.log("clear event handle", handle);
      Meteor.clearTimeout(handle);
      handle = null;
    };
    switch(eventHandle.origType){
      case 'change':
        if(!processChangeAsInput){
          focused.set();
          // console.log("APPLY EVENT CHANGE", template.data);
          if(!jqueryvalueField || jqueryvalueField && template.view && !template.view.isDestroyed && template.$(jqueryvalueField).length > 0){
            func.apply(context, [event, template]);
          }
          break;
        }
      // case 'keyup':
      case 'keydown':
      case 'keypress':
      case 'input':
        // console.log("INPUT EVENT CALLED", event, template, bufferTime, new Date());
        handle = Meteor.setTimeout(function(){  // delay applying the function
          // console.log("APPLY EVENT INPUT", template.data, new Date());
          Meteor.clearTimeout(handle);
          handle = null;
          if(!jqueryvalueField || jqueryvalueField && template.view && !template.view.isDestroyed && template.$(jqueryvalueField).length > 0){
            func.apply(context, [event, template]);
          }
        }, bufferTime);
        // console.log("set event handle", handle);
        break;

      case 'focus':
        // let other actions be completed before (like other fields blur)
        // Meteor.defer(()=>{
          // if really fast focus then blur, the element is blurred before focus. avoid that, activate focus only if still focused on activation
          // console.log("IS ELEMENT ACTIVE", document.activeElement.id, event.currentTarget.id);
          // if(document.activeElement && event.currentTarget && document.activeElement.id == event.currentTarget.id){
            if(_.isFunction(focus)) focus.apply(context, [event, template]);
            // reset locakable when the route changes without losing focus because of side mouse buttons navigation in history, for example. Really, just a failsafe...
            if(!template.isSetAutoDestroy){
              Router.afterNextPathChangeHook(()=>{
                // console.log("reset focus lib");
                if(_.isFunction(blur)) blur.apply(context, [event, template]);
                valueWhenFocused = null;
                focusedValueSet = false;
                focused.set();
                // console.log("APPLY EVENT FOCUS", template.data);
                if(!jqueryvalueField || jqueryvalueField && template.view && !template.view.isDestroyed && template.$(jqueryvalueField).length > 0){
                  func.apply(context, [event, template]);
                }
              });
              template.isSetAutoDestroy = true;
            }
            focused.set(event.currentTarget && event.currentTarget.id || eventHandle.selector);
          // }
        // });
        break;
      case 'blur':
        // Meteor.defer(()=>{
          if(_.isFunction(blur)) blur.apply(context, [event, template]);
        // });
        focused.set();
        // console.log("APPLY EVENT BLUR", template.data);
        if(!jqueryvalueField || jqueryvalueField && template.view && !template.view.isDestroyed && template.$(jqueryvalueField).length > 0){
          func.apply(context, [event, template]);
        }
        break;
    }
  }
}

export function throttleLockValue(inputId, value){
  // const observe = inputId.startsWith('input_kCfD844CPQ3kchNc4_p42tn9qSqrz7Nb3Xe');
  // if(observe) console.log("throttleLockValue CALL");
  if(inputId){
    if(focused.isEqual(inputId)){
      if(focusedValueSet != inputId){
        // if(observe) console.log("LOCK", inputId, focused.curValue, valueWhenFocused);
        valueWhenFocused = value;
        focusedValueSet = inputId;
      }
      // if(observe) console.log("locked", inputId, valueWhenFocused, value);
      return valueWhenFocused;
    }else{
      if(focusedValueSet == inputId){
        // if(observe) console.log("UNLOCK", inputId, focused.curValue, value);
        valueWhenFocused = null;
        focusedValueSet = false;
      }
      // if(observe) console.log("unlocked", inputId, valueWhenFocused, value);
      return value;
    }
  }else return value;
}

Template.registerHelper('throttleLockValue', throttleLockValue);


// import { throttleInput } from '/imports/tools/client/throttleInput.js';
// search for focus/blur/change/input no find all events that may match throttleEvent

// import { Tracker } from 'meteor/tracker';
//
// Tracker.autorun(function(){
//   console.log("CHANGE FOCUS", focused.get());
// });
