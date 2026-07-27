import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import throwError from '/imports/tools/throwError.js';
import '/imports/components/client/loadingSentence.js';
import './templateImport.html';

Template.templateImport.onCreated(function(){
  this.loaded = new ReactiveVar(false);

  // in case the template name is changed,
  // we need to force a refresh using the loaded variable
  // because Template[context.template] is not reactive
  // in the templateExists helper
  this.autorun(()=>{
    const context = Template.currentData();
    this.loaded.set(!!Template[context.template]);
  });

  this.autorun(async ()=>{
    try{
      const context = Template.currentData();
      if(context.import){
        const {default: importModule} = await import('/imports/tools/client/templateImport/dynamicImportsRegistry.js');
        await importModule(context.import);
        this.loaded.set(true);
      }
    }catch(error){
      console.log("error", error);
      throwError(5001);
      this.loaded.set(true);
    }
  });
});

Template.templateImport.helpers({
  templateExists: (templateName)=>{
    return Template.instance().loaded.get() && !!Template[templateName];
  }
});
