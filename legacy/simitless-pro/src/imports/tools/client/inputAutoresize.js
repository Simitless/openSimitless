// from http://stackoverflow.com/questions/8100770/auto-scaling-inputtype-text-to-width-of-value


////////////////////////////// FOR INPUT WIDTH ONLY, NOT FOR TEXTAREA HEIGHT //////////////////////////////////////

//JQuery plugin:
$.fn.textWidth = function(_text, _font){//get width of text with font.  usage: $("div").textWidth();
        var fakeEl = $('<span>').hide().appendTo(document.body).text(_text || this.val() || this.text()).css({font: _font || this.css('font'), whiteSpace: "pre"}),
            width = fakeEl.width();
        fakeEl.remove();
        return width;
    };

$.fn.autoresizeinput = function(options){//resizes elements based on content size.  usage: $('input').autoresize({padding:10,minWidth:0,maxWidth:100});
  options = $.extend({padding:10,minWidth:0,maxWidth:10000}, options||{});
  $(this).on('input', function() {
    $(this).css('width', Math.min(options.maxWidth,Math.max(options.minWidth,$(this).textWidth() + options.padding)));
  }).trigger('input');
  return this;
}


//   this.$("input.autoresize").autoresize({padding:20,minWidth:40,maxWidth:300});
