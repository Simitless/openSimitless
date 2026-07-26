import { Template } from 'meteor/templating';
import './homebackground.html';
import './homebackground.css';

Template.homebackground.events({
  "click .event_egg1": function(event, template){
    console.log("Egg!");
    stopEvent(event, template, this);

    const snake = template.$('.snake');
    if(snake.hasClass('snake_purple')){
      snake.removeClass("snake_purple").addClass("snake_orange");
    }else{
      snake.removeClass("snake_orange").addClass("snake_purple");
    }
  }
});
