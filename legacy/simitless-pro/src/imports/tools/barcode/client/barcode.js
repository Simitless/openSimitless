import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Random } from 'meteor/random';
import JsBarcode from 'jsbarcode'; //https://github.com/lindell/JsBarcode/wiki/Options#valid
import './barcode.html';
// import './barcode.css';

Template.barcode.onCreated(function(){
  this.codeId = 'barcode_'+Random.id();
});

Template.barcode.onRendered(function(){
  Meteor.defer(()=>{
    this.autorun(()=>{
      this.$('#'+this.codeId).JsBarcode(
        ""+Template.currentData().text,
        {
          format: 'CODE128',
          width: 1.4,
          height: 22,
          background: 'transparent',
          margin: 1,
          fontSize: 12,
        }
      );
    });
  });
});
