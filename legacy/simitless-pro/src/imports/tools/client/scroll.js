// http://stackoverflow.com/questions/8917921/cross-browser-javascript-not-jquery-scroll-to-top-animation


// document.getElementsByTagName('button')[0].onclick = function () {
//     scrollTo(document.body, 0, 1250);
// }

// import { scrollTo, scrollScreen } from '/imports/tools/client/scroll.js';

export function scrollTo(toElementSelector, duration=500, functionName="easeInOut") {  // import { scrollTo } from '/imports/tools/client/scroll.js';
    const body = document.body || document.documentElement;
    const start = document.scrollingElement.scrollTop;
    const element = $(toElementSelector);
    const change = ((element && element[0] && element[0].offsetTop) || 0) - start;
    const increment = 20;

    const func = easingFuncs[functionName] || easingFuncs["easeInOut"];

    function animateScroll(elapsedTime) {
        elapsedTime += increment;
        document.scrollingElement.scrollTop = func(elapsedTime, start, change, duration);
        if (elapsedTime < duration) {
            setTimeout(function() {
                animateScroll(elapsedTime);
            }, increment);
        }
    };

    animateScroll(0);
}

//http://robertpenner.com/easing/
// http://www.timotheegroleau.com/Flash/experiments/easing_function_generator.htm
const easingFuncs = {
    easeInOut: function(t, b, c, d) {
  	const ts=(t/=d)*t;
  	const tc=ts*t;
  	return b+c*(6*tc*ts + -15*ts*ts + 10*tc);
  }
  // function(currentTime, start, change, duration) {
  //   currentTime /= duration / 2;
  //   if (currentTime < 1) {
  //     return change / 2 * currentTime * currentTime + start;
  //   }
  //   currentTime -= 1;
  //   return -change / 2 * (currentTime * (currentTime - 2) - 1) + start;
  // },
  // oscillate: function(t, b, c, d) {
  //   const ts=(t/=d)*t;
  //   const tc=ts*t;
  //   return b+c*(-3.7025*tc*ts + 6.4075*ts*ts + -13.205*tc + 15.3*ts + -3.8*t);
  // },
  // maybe: function(t, b, c, d) {
  // 	const ts=(t/=d)*t;
  // 	const tc=ts*t;
  // 	return b+c*(9.79999999999999*tc*ts + -32.9*ts*ts + 40.8*tc + -20*ts + 3.3*t);
  // }
}
