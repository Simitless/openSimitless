import { Meteor } from 'meteor/meteor';
import { Random } from 'meteor/random';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';

// import {onCreateUserListingSubscribe, onDestroyedUserListingSubscribe} from '/imports/data/input/client/objects/inputs/fields/userselect/userListMultiplexSubscriptions.js';


//////////////////// system to mutualize subscription when repeated ///////////////////////////////////
const subRepoActive = {};
const subscriptionsActive = {}

function addActiveSub(tmpid, appId, typeId){
  const hash = appId + '_' + typeId;

  // ensure memory structures
  if(!subRepoActive[hash]) subRepoActive[hash] = [];
  if(!subscriptionsActive[hash]) subscriptionsActive[hash] = [];

  // ensure subscription if it had none before
  if(subRepoActive[hash].length <= 0){
    // console.log("multiplex subscribe active", hash);
    subscriptionsActive[hash] = Meteor.subscribe("data.activeUsersOfApp", appId, typeId); // values for edition
  }

  // add template to list
  subRepoActive[hash].push(tmpid);
}
function cleanActiveSub(tmpid, appId, typeId){
  const hash = appId + '_' + typeId;
  if(subRepoActive[hash]){
    // remove template from list
    const index = subRepoActive[hash].indexOf(tmpid);
    if (index !== -1) {
      subRepoActive[hash].splice(index, 1);
    }

    // unsubscribe if none remain
    if(subscriptionsActive[hash] && (!subRepoActive[hash] || subRepoActive[hash].length <= 0)){
      // console.log("multiplex subscribe cleanup", hash);
      subscriptionsActive[hash].stop();
    }
  }
}

const subRepoListed = {};
const subRepoParentValue = {};
const subscriptionsListed = {}

function addListedSub(tmpid, appId, typeId, parentId, value){
  // console.log("add Multiplex Listed user value sub", tmpid, appId, typeId, parentId, value);

  if(value){
    const valueHash = appId + '_' + typeId+ '_' + value;
    const recordId = appId + '_' + typeId+ '_' + parentId; // need to memorize the hash based on some fixed id as the value can change

    // ensure memory structures
    if(!subRepoListed[valueHash]) subRepoListed[valueHash] = [];
    if(!subscriptionsListed[valueHash]) subscriptionsListed[valueHash] = [];
    subRepoParentValue[recordId] = valueHash;

    // ensure subscription if it had none before
    if(!subRepoListed[valueHash] || subRepoListed[valueHash].length <= 0){
      // console.log("multiplex subscribe list", valueHash, recordId);
      subscriptionsListed[valueHash] = Meteor.subscribe("data.activeUsersOfAppListed", appId, typeId, _.ensureArray(value)); // value for showing
    }

    // add template to list
    subRepoListed[valueHash].push(tmpid);
  }
}
function cleanListedSub(tmpid, appId, typeId, parentId){
  const recordId = appId + '_' + typeId+ '_' + parentId;
  const hash = subRepoParentValue[recordId];
  // remove template from list
  if(hash && subRepoListed[hash]){
    delete subRepoParentValue[recordId]; // clean memory

    const index = subRepoListed[hash].indexOf(tmpid);
    if (index !== -1) {
      subRepoListed[hash].splice(index, 1);
    }

    // unsubscribe if none remain
    if(subscriptionsListed[hash] && (!subRepoListed[hash] || subRepoListed[hash].length <= 0)){
      // console.log("multiplex subscribe cleanup", hash, recordId);
      subscriptionsListed[hash].stop();
    }
  }
}
/////////////////////////////////// end of mutualizing subscription /////////////////////////////////


const updateContext = function(template, context){
  template.editable.set(context.editable);
  template.appId.set(context.app && context.app._id);
  template.typeId.set(context.type && context.type._id);
  template.parentId.set(context.parent && context.parent._id);
  template.value.set(context.value);
}

export function onCreateUserListingSubscribe(template){
  if(!template) template = this;
  if(!template.id) template.id = Random.id();

  template.editable = new ReactiveVar(template.data.editable);
  template.appId = new ReactiveVar(template.data.app && template.data.app._id);
  template.typeId = new ReactiveVar(template.data.type && template.data.type._id);
  template.parentId = new ReactiveVar(template.data.parent && template.data.parent._id);
  template.value = new ReactiveVar(template.data.value);

  // console.log("userSelectCreateSubscribe", this);
  // const updateThisContext = _.debounce(updateContext, 500);

  template.autorun(()=>{
    // need to filter reactivity to avoid re-runing expensive subscribes and throttle as the updates bounce with reactivity and latency compensation (maybe it bounces abnormally too much...)
    updateContext(template, Template.currentData());
  });

  template.autorun(()=>{
    cleanActiveSub(template.id, template.appId.get(), template.typeId.get());
    template.parentId.get() && cleanListedSub(template.id, template.appId.get(), template.typeId.get(), template.parentId.get());

    if(template.editable.get()){
      addActiveSub(template.id, template.appId.get(), template.typeId.get());
    }else if(!s.isBlank(template.value.get())){
      template.parentId.get() && addListedSub(template.id, template.appId.get(), template.typeId.get(), template.parentId.get(), template.value.get());
    }
  })
}

export function onDestroyedUserListingSubscribe(template){
  if(!template) template = this;
  cleanActiveSub(template.id, template.data.app._id, template.data.type._id);
  template.data.parent && cleanListedSub(template.id, template.data.app._id, template.data.type._id, template.data.parent._id);
}
