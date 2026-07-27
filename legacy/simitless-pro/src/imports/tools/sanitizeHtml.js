import sanitizer from 'sanitize-html';

// CSS units = cm|mm|in|px|pt|pc|em|ex|ch|rem|vw|vh|vmin|vmax|%|
const RE = {
  floatSize: [/^[\d\.]+(?:cm|mm|in|px|pt|pc|em|ex|ch|rem|vw|vh|vmin|vmax|%|)$/],
  multiFloatSize: /^([auto]|([\d\.]+(?:cm|mm|in|px|pt|pc|em|ex|ch|rem|vw|vh|vmin|vmax|%|))[\s]?)*$/, //used for example for margin: 12px 6px 10px;
  intSize: [/^\d+(?:cm|mm|in|px|pt|pc|em|ex|ch|rem|vw|vh|vmin|vmax|%|)$/],
  colors: [
    /^\#(0x)?[0-9a-f]+$/i, //3,6,8 digits and sometimes other
    /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/,
    /^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/,
    /^(AliceBlue|AntiqueWhite|Aqua|Aquamarine|Azure|Beige|Bisque|Black|BlanchedAlmond|Blue|BlueViolet|Brown|BurlyWood|CadetBlue|Chartreuse|Chocolate|Coral|CornflowerBlue|Cornsilk|Crimson|Cyan|DarkBlue|DarkCyan|DarkGoldenRod|DarkGray|DarkGrey|DarkGreen|DarkKhaki|DarkMagenta|DarkOliveGreen|DarkOrange|DarkOrchid|DarkRed|DarkSalmon|DarkSeaGreen|DarkSlateBlue|DarkSlateGray|DarkSlateGrey|DarkTurquoise|DarkViolet|DeepPink|DeepSkyBlue|DimGray|DimGrey|DodgerBlue|FireBrick|FloralWhite|ForestGreen|Fuchsia|Gainsboro|GhostWhite|Gold|GoldenRod|Gray|Grey|Green|GreenYellow|HoneyDew|HotPink|IndianRed |Indigo|Ivory|Khaki|Lavender|LavenderBlush|LawnGreen|LemonChiffon|LightBlue|LightCoral|LightCyan|LightGoldenRodYellow|LightGray|LightGrey|LightGreen|LightPink|LightSalmon|LightSeaGreen|LightSkyBlue|LightSlateGray|LightSlateGrey|LightSteelBlue|LightYellow|Lime|LimeGreen|Linen|Magenta|Maroon|MediumAquaMarine|MediumBlue|MediumOrchid|MediumPurple|MediumSeaGreen|MediumSlateBlue|MediumSpringGreen|MediumTurquoise|MediumVioletRed|MidnightBlue|MintCream|MistyRose|Moccasin|NavajoWhite|Navy|OldLace|Olive|OliveDrab|Orange|OrangeRed|Orchid|PaleGoldenRod|PaleGreen|PaleTurquoise|PaleVioletRed|PapayaWhip|PeachPuff|Peru|Pink|Plum|PowderBlue|Purple|RebeccaPurple|Red|RosyBrown|RoyalBlue|SaddleBrown|Salmon|SandyBrown|SeaGreen|SeaShell|Sienna|Silver|SkyBlue|SlateBlue|SlateGray|SlateGrey|Snow|SpringGreen|SteelBlue|Tan|Teal|Thistle|Tomato|Turquoise|Violet|Wheat|White|WhiteSmoke|Yellow|YellowGreen)$/i, //https://www.w3schools.com/colors/colors_names.asp
    /^initial|inherit$/
  ],
  // colorsAsOne: [
  //   /^(\#(0x)?[0-9a-f]+$)|(rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\))|(rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\))|(AliceBlue|AntiqueWhite|Aqua|Aquamarine|Azure|Beige|Bisque|Black|BlanchedAlmond|Blue|BlueViolet|Brown|BurlyWood|CadetBlue|Chartreuse|Chocolate|Coral|CornflowerBlue|Cornsilk|Crimson|Cyan|DarkBlue|DarkCyan|DarkGoldenRod|DarkGray|DarkGrey|DarkGreen|DarkKhaki|DarkMagenta|DarkOliveGreen|DarkOrange|DarkOrchid|DarkRed|DarkSalmon|DarkSeaGreen|DarkSlateBlue|DarkSlateGray|DarkSlateGrey|DarkTurquoise|DarkViolet|DeepPink|DeepSkyBlue|DimGray|DimGrey|DodgerBlue|FireBrick|FloralWhite|ForestGreen|Fuchsia|Gainsboro|GhostWhite|Gold|GoldenRod|Gray|Grey|Green|GreenYellow|HoneyDew|HotPink|IndianRed |Indigo|Ivory|Khaki|Lavender|LavenderBlush|LawnGreen|LemonChiffon|LightBlue|LightCoral|LightCyan|LightGoldenRodYellow|LightGray|LightGrey|LightGreen|LightPink|LightSalmon|LightSeaGreen|LightSkyBlue|LightSlateGray|LightSlateGrey|LightSteelBlue|LightYellow|Lime|LimeGreen|Linen|Magenta|Maroon|MediumAquaMarine|MediumBlue|MediumOrchid|MediumPurple|MediumSeaGreen|MediumSlateBlue|MediumSpringGreen|MediumTurquoise|MediumVioletRed|MidnightBlue|MintCream|MistyRose|Moccasin|NavajoWhite|Navy|OldLace|Olive|OliveDrab|Orange|OrangeRed|Orchid|PaleGoldenRod|PaleGreen|PaleTurquoise|PaleVioletRed|PapayaWhip|PeachPuff|Peru|Pink|Plum|PowderBlue|Purple|RebeccaPurple|Red|RosyBrown|RoyalBlue|SaddleBrown|Salmon|SandyBrown|SeaGreen|SeaShell|Sienna|Silver|SkyBlue|SlateBlue|SlateGray|SlateGrey|Snow|SpringGreen|SteelBlue|Tan|Teal|Thistle|Tomato|Turquoise|Violet|Wheat|White|WhiteSmoke|Yellow|YellowGreen)|(initial|inherit)/i ],
  value: [/\w .\/()\-!/],
};

export default function sanitizeHtml(html){
  return sanitizer(html, {
    allowedTags: [ 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'p', 'a', 'span', 'ul', 'ol',
      'nl', 'li', 'b', 'i', 'u', 'strong', 'em', 'strike', 'sup', 'sub', 'code', 'hr', 'br', 'div',
      'table', 'thead', 'caption', 'tbody', 'tr', 'th', 'td', 'pre', 'iframe', 'mark', 'small', 'ins',
      'delete', 'samp', 'kbd', 'var', 'img', 'figure', 'figcaption'],
    allowedClasses: {
      'table': [ 'table', 'table-bordered' ],
      'div': [ 'page-break' ],
    },
    allowedAttributes: {
      '*': [ 'style', 'data-*', 'align', 'alt', 'center', 'bgcolor', 'id', 'name', 'class', 'role', 'title' ],
      // table: ['class'],
      a: [ 'href', 'target', 'rel', 'name', 'class'],
      // We don't currently allow img itself by default, but this
      // would make sense if we did. You could add srcset here,
      // and if you do the URL is checked for safety
      img: [ 'src', 'data-filename', 'width', 'height', 'class', 'min-height','max-height', 'min-width', 'max-width' ],
      iframe: [ 'src', 'frameborder', 'width', 'height', 'allowfullscreen', 'allow', 'title'],
      table: [ 'border', 'cellspacing', 'cellpadding', 'width', 'height', 'min-height','max-height', 'min-width', 'max-width', 'bgcolor' ],
      tr: ['scope', 'bgcolor', 'width', 'height', 'min-height','max-height', 'min-width', 'max-width'],
      th: ['scope'],
      td: ['scope'],
    },
    transformTags: {
      'font': function(tagName, attribs) {
        let ret;
        if(attribs.face){
          ret = {
            tagName: 'span',
            attribs: {
              'style': 'font-family: '+attribs.face+';',
            }
          }
        }else if(attribs.color){
          ret = {
            tagName: 'span',
            attribs: {
              'style': 'color: '+attribs.color+';',
            }
          }
        }else {
          ret = {
            tagName: 'span',
            attribs: {
              'style': attribs.style,
            }
          }
        }
        // console.log("transform", {tagName, attribs}, ret);
        return ret;
      }
    },
    // Lots of these won't come up by default because we don't allow them
    selfClosing: [ 'img', 'br', 'hr', 'area', 'base', 'basefont', 'input', 'link', 'meta' ],
    // URL schemes we permit
    allowedSchemes: [ 'http', 'https', 'ftp', 'mailto', 'tel' ],
    allowedSchemesByTag: { img: ['data', 'blob', 'http', 'https', 'ftp']},
    allowedSchemesAppliedToAttributes: [ 'href', 'src', 'cite' ],
    allowProtocolRelative: true,
    allowedStyles: {
     '*': {
       'color': RE.colors, // Match HEX and RGB
       'background-color': RE.colors,
       'border-bottom-color': RE.colors,
       'border-color': RE.colors,
       'border-left-color': RE.colors,
       'border-right-color': RE.colors,
       'border-top-color': RE.colors,
       'caret-color': RE.colors,
       'column-rule-color': RE.colors,
       'outline-color': RE.colors,
       'text-decoration-color': RE.colors,
       'text-decoration': /^((none|underline|overline|line-through|initial|inherit)?[\s]?((\#(0x)?[0-9a-f]+$)|(rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\))|(rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\))|(AliceBlue|AntiqueWhite|Aqua|Aquamarine|Azure|Beige|Bisque|Black|BlanchedAlmond|Blue|BlueViolet|Brown|BurlyWood|CadetBlue|Chartreuse|Chocolate|Coral|CornflowerBlue|Cornsilk|Crimson|Cyan|DarkBlue|DarkCyan|DarkGoldenRod|DarkGray|DarkGrey|DarkGreen|DarkKhaki|DarkMagenta|DarkOliveGreen|DarkOrange|DarkOrchid|DarkRed|DarkSalmon|DarkSeaGreen|DarkSlateBlue|DarkSlateGray|DarkSlateGrey|DarkTurquoise|DarkViolet|DeepPink|DeepSkyBlue|DimGray|DimGrey|DodgerBlue|FireBrick|FloralWhite|ForestGreen|Fuchsia|Gainsboro|GhostWhite|Gold|GoldenRod|Gray|Grey|Green|GreenYellow|HoneyDew|HotPink|IndianRed |Indigo|Ivory|Khaki|Lavender|LavenderBlush|LawnGreen|LemonChiffon|LightBlue|LightCoral|LightCyan|LightGoldenRodYellow|LightGray|LightGrey|LightGreen|LightPink|LightSalmon|LightSeaGreen|LightSkyBlue|LightSlateGray|LightSlateGrey|LightSteelBlue|LightYellow|Lime|LimeGreen|Linen|Magenta|Maroon|MediumAquaMarine|MediumBlue|MediumOrchid|MediumPurple|MediumSeaGreen|MediumSlateBlue|MediumSpringGreen|MediumTurquoise|MediumVioletRed|MidnightBlue|MintCream|MistyRose|Moccasin|NavajoWhite|Navy|OldLace|Olive|OliveDrab|Orange|OrangeRed|Orchid|PaleGoldenRod|PaleGreen|PaleTurquoise|PaleVioletRed|PapayaWhip|PeachPuff|Peru|Pink|Plum|PowderBlue|Purple|RebeccaPurple|Red|RosyBrown|RoyalBlue|SaddleBrown|Salmon|SandyBrown|SeaGreen|SeaShell|Sienna|Silver|SkyBlue|SlateBlue|SlateGray|SlateGrey|Snow|SpringGreen|SteelBlue|Tan|Teal|Thistle|Tomato|Turquoise|Violet|Wheat|White|WhiteSmoke|Yellow|YellowGreen)|(initial|inherit))?[\s]?(solid|double|dotted|dashed|wavy|initial|inherit)?)|initial|inherit$/i,
       'text-decoration-line': [/^none|underline|overline|line-through|initial|inherit$/],
       'text-decoration-style': [/^solid|double|dotted|dashed|wavy|initial|inherit$/],
       'text-align': [/^left|right|center$/],
       'vertical-align': [RE.floatSize[0],/^baseline|sub|super|top|text-top|middle|bottom|text-bottom|initial|inherit$/],
       'float': [/^none|left|right|initial|inherit$/],
       'margin': [RE.multiFloatSize, /^auto|none|initial|inherit$/ ],
       'margin-right': [RE.multiFloatSize, /^auto|none|initial|inherit$/ ],
       'margin-left': [RE.multiFloatSize, /^auto|none|initial|inherit$/ ],
       'margin-top': [RE.multiFloatSize, /^auto|none|initial|inherit$/ ],
       'margin-bottom': [RE.multiFloatSize, /^auto|none|initial|inherit$/ ],
       'padding': [RE.multiFloatSize, /^initial|inherit$/ ],
       'padding-right': RE.floatSize,
       'padding-left': RE.floatSize,
       'padding-top': RE.floatSize,
       'padding-bottom': RE.floatSize,
       'font-size': [RE.intSize[0], /^medium|xx-small|x-small|small|large|x-large|xx-large|smaller|larger|initial|inherit$/], // Match any number with px, em, % or other units
       'line-height': RE.floatSize,
       'font-family': [/^[\w\s,"'-]+$/i],
       'width': RE.floatSize,
       'height': RE.floatSize,
       'min-height': RE.floatSize,
       'max-height': RE.floatSize,
       'min-width': RE.floatSize,
       'max-width': RE.floatSize,
       'display': [/^inline|block|contents|flex|grid|inline-block|inline-flex|inline-grid|inline-table|list-item|run-in|table|table-caption|table-column-group|table-header-group|table-footer-group|table-row-group|table-cell|table-column|table-row|none|initial|inherit$/],
       'border-collapse': [/^separate|collapse|initial|inherit$/],
       'border-width': [RE.floatSize[0],/^medium|thin|thick|initial|inherit$/],
       'border-style': [/^none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset|initial|inherit$/],
       'list-style-type': [/^disc|armenian|circle|cjk-ideographic|decimal|decimal-leading-zero|georgian|hebrew|hiragana|hiragana-iroha|katakana|katakana-iroha|lower-alpha|lower-greek|lower-latin|lower-roman|none|square|upper-alpha|upper-greek|upper-latin|upper-roman|initial|inherit$/ ],

       //TODO add more to list as needed https://www.w3schools.com/cssref/
     },
     'div': {
      'page-break-after': [/^always$/],
     }
   },
 });
}
