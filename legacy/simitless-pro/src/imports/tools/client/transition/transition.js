import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import 'animate.css';
import './transition.html';

// inspired from https://github.com/webtempest/meteor-animate/


const ENDTRANSITION = 'transitionend webkitTransitionEnd oTransitionEnd MSTransitionEnd transitionEnd msTransitionEnd animationend webkitAnimationEnd oAnimationEnd MSAnimationEnd animationEnd msAnimationEnd';

const Transitions = (function() {
  function Transitions(options) {
    var defaults, self;
    defaults = {
      onScreenClass: '',
      offScreenClass: '',
      hiddenClass: 'out',
      animateClass: "animated"
    };
    this.opt = _.defaults(options, defaults);
    this.opt.insertTimeout = this.getInsertTimeout();
    this.opt.removeTimeout = this.getRemoveTimeout();
    this.opt.parentNode._uihooks = this.createHooks();
    self = this;
    this.setupStyles();
    _.each($(this.opt.parentNode).find('.animated.out'), function(item) {
      return self.insertElement(item, null);
    });
  }

  Transitions.prototype.setupStyles = function() {
    var randName, styleInjection;
    if (this.opt.inDuration || this.opt.outDuration) {
      randName = this.opt.onScreenClass + _.random(0, 1000);
      styleInjection = $("<style></style>");
      $(this.opt.parentNode).addClass(randName);
      if (this.opt.inDuration) {
        styleInjection.append("." + randName + " .animated." + this.opt.onScreenClass + " {-webkit-animation-duration: " + this.opt.inDuration + "ms;animation-duration: " + this.opt.inDuration + "ms;}");
      }
      if (this.opt.outDuration) {
        styleInjection.append("." + randName + " .animated." + this.opt.offScreenClass + " {-webkit-animation-duration: " + this.opt.outDuration + "ms;animation-duration: " + this.opt.outDuration + "ms;}");
      }
      return $(this.opt.parentNode).append(styleInjection);
    }
  };

  Transitions.prototype.getInsertTimeout = function() {
    if (this.opt.inDuration) {
      return parseInt(this.opt.inDuration);
    }
    switch (this.opt.onScreenClass) {
      case 'hinge':
        return 2000;
      case 'bounceIn':
        return 750;
      default:
        return 1000;
    }
  };

  Transitions.prototype.getRemoveTimeout = function() {
    if (this.opt.outDuration) {
      return parseInt(this.opt.outDuration);
    }
    switch (this.opt.offScreenClass) {
      case 'hinge':
        return 2000;
      case 'bounceOut':
        return 750;
      case 'flipOutX':
        return 750;
      case 'flipOutY':
        return 750;
      default:
        return 1000;
    }
  };

  Transitions.prototype.insertElement = function(node, next) {
    var $node, $parent, finish, insert, self;
    self = this;
    $node = $(node);
    $parent = $(self.opt.parentNode);
    $node.addClass(self.opt.animateClass + " " + self.opt.hiddenClass);
    $node.attr('hidden', true);
    $(next).before($node);
    finish = function(e) {
      $node.removeClass(self.opt.onScreenClass);
      return node.setAttribute('inserting', false);
    };
    insert = function() {
      $node.width();
      $node.attr('hidden', false);
      $node.removeClass(self.opt.hiddenClass);
      $node.addClass(self.opt.onScreenClass);
      return $node.one(ENDTRANSITION, finish);
    };
    if (self.removing) {
      return Meteor.setTimeout(insert, self.opt.removeTimeout);
    } else {
      return insert();
    }
  };

  Transitions.prototype.removeElement = function(node) {
    var $node, remove, self;
    $node = $(node);
    self = this;
    $node.addClass(self.opt.animateClass);
    remove = function(e) {
      self.removing = false;
      return $node.remove();
    };
    if (self.opt.offScreenClass) {
      $node.addClass(self.opt.offScreenClass);
      self.removing = true;
      return $node.one(ENDTRANSITION, remove);
    } else {
      return remove();
    }
  };

  Transitions.prototype.createHooks = function() {
    return {
      opt: this.opt,
      insertElement: this.insertElement,
      removeElement: this.removeElement
    };
  };

  return Transitions;
})();

Template.transition.onRendered(function() {
  var inDuration, outDuration, params, parentNode, ref, ref1, ref10, ref11, ref12, ref13, ref14, ref2, ref3, ref4, ref5, ref6, ref7, ref8, ref9, transitionIn, transitionOut, transitions;
  transitionIn = ((ref = this.data) != null ? (ref1 = ref["in"]) != null ? (ref2 = ref1.match(/^(.*)\:/)) != null ? ref2[1] : void 0 : void 0 : void 0) || ((ref3 = this.data) != null ? ref3["in"] : void 0);
  transitionOut = ((ref4 = this.data) != null ? (ref5 = ref4.out) != null ? (ref6 = ref5.match(/^(.*)\:/)) != null ? ref6[1] : void 0 : void 0 : void 0) || ((ref7 = this.data) != null ? ref7.out : void 0);
  inDuration = (ref8 = this.data) != null ? (ref9 = ref8["in"]) != null ? (ref10 = ref9.match(/\:(\d*)/)) != null ? ref10[1] : void 0 : void 0 : void 0;
  outDuration = (ref11 = this.data) != null ? (ref12 = ref11.out) != null ? (ref13 = ref12.match(/\:(\d*)/)) != null ? ref13[1] : void 0 : void 0 : void 0;
  if (this.$('>').first().hasClass('transition-wrapper')) {
    parentNode = this.$('>').first()[0];
  } else {
    parentNode = (ref14 = this.firstNode) != null ? ref14.parentNode : void 0;
  }
  params = {
    onScreenClass: transitionIn,
    offScreenClass: transitionOut,
    inDuration: inDuration,
    outDuration: outDuration,
    parentNode: parentNode
  };
  return transitions = new Transitions(params);
});

Template.transition.onDestroyed(function() {
  var ref, ref1;
  return (ref = this.firstNode) != null ? (ref1 = ref.parentNode) != null ? ref1._uihooks = null : void 0 : void 0;
});
