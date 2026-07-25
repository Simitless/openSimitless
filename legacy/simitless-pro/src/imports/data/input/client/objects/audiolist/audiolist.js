import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import '../table/table.js';
import './audiolist.html';

Template.audiolist.onCreated(function(){
  // this.playlist = new ReactiveVar([]);
});

Template.audiolist.helpers({
  // getTracks: function(dataContent){
  //   return _.map(dataContent);
  // }
});

Template.audiolist.events({
});


Template.audiolist.onRendered(function(){
  // var audio = $('audio');
  // var playlist = $('#playlist');
  // var tracks = playlist.find('li a');
  // var current = 0;
  //
  // audio[0].volume = .5;
  // playlist.find('a').click(function(e){
  //   e.preventDefault();
  //   const link = $(this);
  //   current = link.parent().index();
  //   run(link, audio[0]);
  // });
  // audio[0].addEventListener('ended',function(e){
  //   current++;
  //   if (current == (tracks.length - 1)){
  //     current = 0;
  //     link = playlist.find('a')[0];
  //   }else{
  //     link = playlist.find('a')[current];
  //   }
  //   run($(link),audio[0]);
  // });
  //
  // function run(link, player){
  //   player.src = link.attr('href');
  //   link.parent().addClass('active').siblings().removeClass('active');
  //   audio[0].load();
  //   audio[0].play();
  // }
});
