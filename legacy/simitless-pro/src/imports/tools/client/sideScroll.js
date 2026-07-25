
// import { sideScroll } from '/imports/tools/client/sideScroll.js';

export function sideScroll(element, direction, speed, distance, step){ // based on http://jsfiddle.net/pGR3B/2/
    scrollAmount = 0;
    const slideTimer = setInterval(function(){
        if(direction == 'left'){
            element.scrollLeft -= step;
        } else {
            element.scrollLeft += step;
        }
        scrollAmount += step;
        if(scrollAmount >= distance){
            window.clearInterval(slideTimer);
        }
    }, speed);
}
