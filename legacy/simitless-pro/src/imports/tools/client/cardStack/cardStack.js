import { SimLog } from '/imports/tools/simlog.js';
import './cardStack.css';


export function cardStackSlideNextTypes(event, template){
  stopEvent(event, template, this);
  template.$(".cardPiles").addClass("slideRight");
  Meteor.setTimeout(function(){
    SimLog.timeout(10);
    template.scrollTypeIndex.inc(3);
    Meteor.setTimeout(function(){
      SimLog.timeout(11);
      template.$(".cardPiles").removeClass("slideRight");
    }, 300);
  }, 100);
}

export function cardStackSlidePreviousTypes(event, template){
  stopEvent(event, template, this);
  template.$(".cardPiles").addClass("slideLeft");
  Meteor.setTimeout(function(){
    SimLog.timeout(12);
    template.scrollTypeIndex.dec(3);
    Meteor.setTimeout(function(){
      SimLog.timeout(13);
      template.$(".cardPiles").removeClass("slideLeft");
    }, 300);
  }, 100);
}
