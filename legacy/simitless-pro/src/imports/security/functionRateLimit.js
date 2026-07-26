
export function rateLimit(fn, delay, context){
  var canInvoke = true,
      queue = [],
      timeout,
      limited = function () {
          queue.push({
              context: context || this,
              arguments: Array.prototype.slice.call(arguments)
          });
          if (canInvoke) {
              canInvoke = false;
              timeEnd();
          }
      };
  function run(context, args) {
      fn.apply(context, args);
  }
  function timeEnd() {
      var e;
      if (queue.length) {
          e = queue.splice(0, 1)[0];
          run(e.context, e.arguments);
          timeout = window.setTimeout(timeEnd, delay);
      } else
          canInvoke = true;
  }
  limited.reset = function () {
      window.clearTimeout(timeout);
      queue = [];
      canInvoke = true;
  };
  return limited;
}


  // const queue = [], timer = null;
  //
  // function processQueue() {
  //   const item = queue.shift();
  //   if (item)
  //     fn.apply(item.context, item.arguments);
  //   if (queue.length === 0)
  //     clearInterval(timer), timer = null;
  // }
  //
  // return function limited() {
  //   queue.push({
  //     context: context || this,
  //     arguments: [].slice.call(arguments)
  //   });
  //   if (!timer) {
  //     processQueue();  // start immediately on the first invocation
  //     timer = setInterval(processQueue, delay);
  //   }
  // }
