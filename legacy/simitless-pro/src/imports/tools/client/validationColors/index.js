import { Template } from 'meteor/templating';
import './validationColors.css';

export const ValidationErrors = { //import { ValidationErrors } from '/imports/tools/client/validationColors/';
  colors: { // ValidationErrors.colors.
    error: "rgba(250, 50, 10, 0.8)",
    warn: "rgba(250, 200, 50, 0.8)",
    valid: "rgba(20, 175, 100, 0.8)",
  },
  styles: { //styles
    underline: "color: #COLOR#; text-decoration: underline;",
    fullText: "color: #COLOR#;",
    box: "border-color: #COLOR#; box-shadow: 0 1px 1px #COLOR# inset, 0 0 8px #COLOR#; outline: 0 none;",
  },
  css: {}, // ValidationErrors.css
};

_.keys(ValidationErrors.styles).forEach((style)=>{
  ValidationErrors.css[style] = {};
  _.keys(ValidationErrors.colors).forEach((color)=>{
    ValidationErrors.css[style][color] = s.replaceAll(ValidationErrors.styles[style], "#COLOR#", ValidationErrors.colors[color]);
  });
});

Template.registerHelper("cssValidInput", function (level, style) {
    if(!!~(_.keys(ValidationErrors.colors)).indexOf(level)){
      if(!!~(_.keys(ValidationErrors.styles)).indexOf(style)){
        return ValidationErrors.css[style][level];
      }else{
        return ValidationErrors.css.box[level];
      }
    }
});
