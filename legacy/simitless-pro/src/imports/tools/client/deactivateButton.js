import { Template } from 'meteor/templating';

// var button = template.$(".event_");
// var prevButtonContent = deactivatebutton(button);
// reactivatebutton(button, prevButtonContent);

export function deactivatebutton(element){
  if(element){
    const attr = element.attr('class');
    var prev = {
      content: element.html(),
      classes: attr && attr.length > 0 && _.filter(attr.split(/\s+/), function(i){
        return s.startsWith(i,"event_");
      })
    }
    element.html('<i class="fas fa-spinner fa-pulse"></i>').attr("disabled", "disabled").removeClass(prev.classes.join(" "));

    return prev;
  }else console.warn("No button found to replace by a waiting wheel");
}

export function reactivatebutton(element, prev){
  element.html(prev.content).removeAttr("disabled").addClass(prev.classes.join(" "));
}

// global.deactivatebutton = deactivatebutton;
// global.reactivatebutton = reactivatebutton;

// import { deactivatebutton } from '/imports/tools/client/deactivateButton.js';
// import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
// import { reactivatebutton } from '/imports/tools/client/deactivateButton.js';
