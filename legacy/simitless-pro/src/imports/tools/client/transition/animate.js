import 'animate.css';
import './animate.html';

Template.animate.onRendered(function() {
  var $node, animate, animation, delay, ref, ref1, self;
  self = this;
  $node = this.$('>').first();
  animation = ((ref = self.data) != null ? ref.type : void 0) || 'bounce';
  delay = ((ref1 = self.data) != null ? ref1.delay : void 0) && parseInt(self.data.delay) || 200;
  animate = function() {
    return $node.addClass("animated " + animation);
  };
  if (delay) {
    return Meteor.setTimeout(animate, delay);
  } else {
    return animate();
  }
});
