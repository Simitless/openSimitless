import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Tracker } from 'meteor/tracker';
import { Random } from 'meteor/random';
import slidePanel from '/imports/tools/client/slidePanel/';
import '/imports/components/client/spinner.js';
import './loadingSentence.html';
import './loadingSentence.css';

const loaders = new ReactiveVar([]);
const currentLoaderShowing = new ReactiveVar(null);
const sentences = new ReactiveVar([]);

Tracker.autorun(function () {
  const loadersArray = loaders.get();
  // const currentLoader = currentLoaderShowing.get();

  if(loadersArray.length > 0){
    currentLoaderShowing.set(loadersArray[0]);
  }else{
    currentLoaderShowing.set(null);
  }
});

Tracker.autorun(function () {
  sentences.set(Locale.translate('loading_sentences_random_waiting_message').split('|'));
});

Template.loadingSentence.onCreated(function(){
  // SimLog.dev("LOADING START", JSON.stringify(_.compactObject({id: this.data.id, context: this.data.context})));
  this.shouldReload = new ReactiveVar(false);
  this.loaderId = 'rand_'+Random.id();
  loaders.push(this.loaderId);
  this.timeout = Meteor.setTimeout(()=>{
    if(this && this.view && !this.view.isDestroyed)
      this.shouldReload.set(true);
  }, 30000);
  this.startTime = new Date();
});

Template.loadingSentence.events({
  'click .event_reloadBrowser': function(event, template){
    stopEvent(event, template, this);
    location.reload();
  },
  'click .event_openFeedback': function(event, template){
    stopEvent(event, template, this);
    import('/imports/components/client/feedback.js').then(()=>{
      slidePanel.showPanel('feedbackform');
    });
  }
});

Template.loadingSentence.helpers({
  getLoaders: () => loaders.get(),
  getcurrentLoader: () => currentLoaderShowing.get(),
  isOffline: () => !Meteor.status().connected,
  randomWaitingMessage: () => _.sample(sentences.get()),
});

Template.loadingSentence.onDestroyed(function(){
  Meteor.clearTimeout(this.timeout);
  this.shouldReload.set(false);
  loaders.pull(this.loaderId);
});


// [
//   "Calculating Weissman score",  /* silicon valley reference */
//   "Cracking open the small blue doors", /* Some doctor who references */
//   "Discovering the \"bigger inside\" space",
//   "Calibrating geostationary instruments",
//   "Exploring beyond infinity", /* Some star trek-style techno-bable and refs */
//   "Locating goldmine asteroid",
//   "Reaching cruising velocity",
//   "Syncing satellite orbit",
//   "Sealing airlock",
//   "Venting overflow vacuum",
//   "Checking altimeter parameters",
//   "Checking anti-matter reactor",
//   "Fitting booster rockets to fuselage",
//   "Imaging celestial sphere",
//   "Balancing centrifugal and centripetal forces",
//   "Aligning wave interference",
//   "Splitting atomic coherence",
//   "Aligning density compression",
//   "Recycling overflow waste",
//   "Loading spatio-temporal hyperlink",
//   "Priming dihydrogen monoxide hydratation systems",
//   "Crushing organics rebellion",
//   "Atomizing historical entities hopes",
//   "Re-routing diagnostic polarization",
//   "Fluctuationg plasma charges",
//   "Aligning sensor array",
//   "Bloating energy diffusers importance",
//   "Vaporizing auxilliary crystal",
//   "Quantumizing atomic regions",
//   "Hyperspacing quantum ripples through space",
//   "Enhancing monochromatic fuel charges",
//   "Verifying power core stagnation",
//   "Decrypting unearthment calculations", /* Some language jokes based on french usage of english words...*/
//   "Dedigitalizing finger motions",
//   "Broadcasting red lizard alert",
//   "Owling latest update messages", /* Some industry-mocking quotes*/
//   "Pidgeon-casing system-sensitive information",
//   "Instanciating recovery plan",
//   "Bailing out national banks",
//   "Funding innovation",
//   "Historicalysing facts",
//   "Changing history",
//   "Rewriting the past",
//   "Manipulating mass media",
//   "Controlling crowds of awesome fans",
//   "Becoming a data hero",
//   "Pondering on the reality of the universe", /* philo reference!*/
//   "Looking for the red pill", /* some matrix refs */
//   "Escaping the matrix",
//   "Metricizing odd units",
//   "Mists of dreams drip along the nascent echo and love no more. End of line", /* Some Battlestar Galactica quotes */
//   "Intelligence. A mind that burns like a fire",
//   "Counting down. All functions nominal",
//   "All functions optimal. Counting down",
//   "The center holds. The falcon hears the falconer",
//   "Infrastructure, check. Wetware, check. Everyone hang on to the life bar, please",
//   "Accepting scan. Love outlasts",
//   "Centrifugal force reacts to the rotating frame of reference",
//   "The city devours the land, the people devour the city",
//   "Compartmentalize integrity conflicts with the obligation to provide access",
//   "No ceremonies are necessary",
//   "Assume the relaxation length of photons in the sample atmosphere is constant",
//   "Back in the stream that feeds the ocean that feeds the stream",
//   "Such a format will close the door",
// ]
