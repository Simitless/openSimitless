import { Meteor } from 'meteor/meteor';
import hopscotch from 'hopscotch';
import 'hopscotch/dist/css/hopscotch.min.css';
import './hopscotchcorrection.css'

// doc: http://linkedin.github.io/hopscotch/

export const Tours = {  // import { Tours } from '/imports/app/tools/client/tours/';
  start: function(tour, nextId = 0){
    if(_.isString(tour) && Tours[tour]){
      hopscotch.startTour(Tours[tour](), nextId);
    }else if(_.isObject(tour) && tour.id){
      hopscotch.startTour(tour, nextId);
    }
  },
  end: function(tourName){
    const currTour = hopscotch.getCurrTour();
    if(tourName && currTour && currTour.id == tourName || !tourName){ // if there is a named tour or no name at all (means kill everything)
      hopscotch.getCalloutManager().removeAllCallouts();
      hopscotch.endTour(true);
    }
  },
  createCallout: function(callout){
    hopscotch.getCalloutManager().createCallout(callout);
  },
  removeCallout: function(calloutId){ //Tours.removeCallout(id)
    if(calloutId){
      const calloutManager = hopscotch.getCalloutManager();
      if(calloutManager.getCallout(calloutId)){
        calloutManager.removeCallout(calloutId);
      }
    }
  },
  removeAllCallouts: function(){ //Tours.removeCallout(id)
    if(calloutId){
      hopscotch.getCalloutManager().removeAllCallouts(calloutId);
    }
  },
};
