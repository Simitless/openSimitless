import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Random } from 'meteor/random';
import './preventTemplateReuse.html';

Template.preventTemplateReuse.onCreated(function () {
  this.currentHash = new ReactiveVar(this.data.hash);
});

Template.preventTemplateReuse.helpers({
  refreshHash: function(hash){
    const instance = Template.instance();
    Meteor.setTimeout(()=>{
      instance.currentHash.set(hash);
    },50);
  },
  randomText: function(maxLength = 8){
    return s.prune(s.humanize(Random.id()), maxLength, '');
  }
});
