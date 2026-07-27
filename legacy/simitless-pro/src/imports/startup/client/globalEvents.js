
// global event handling when they bubble up to the document
function dismissEvent(event) {
  console.log("disabled link clicked");
  event.stopImmediatePropagation();
  event.preventDefault();
  event.stopPropagation();
}

$(document).on("click", '.disabled', dismissEvent);
$(document).on("click", 'a[href="#"]', dismissEvent);
