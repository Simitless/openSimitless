import { Meteor } from 'meteor/meteor';
import { Blaze } from 'meteor/blaze';
import { Template } from 'meteor/templating';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';

let _isReady = false;
let currentTemplateName = null;
let currentTemplate = null;
let reactiveRootData = new ReactiveVar({});

// function _render(template, data) {
//
// };

export const Renderer = {
  render: (template, data)=>{
    if(currentTemplateName != template){ // new template, discard old, render new with data
      // remove old view
      Renderer.reset();
      if(Template[template]){
        reactiveRootData.curValue = data; // no need to trigger redraw if we're gonna destroy it anyway
        currentTemplate = Blaze.renderWithData(Template[template], ()=>{ return reactiveRootData.get()}, document.body);
        currentTemplateName = template;
      }else{
        console.error(template+' does not exist as a template in Template.');
        import('/imports/components/client/404.js').then(()=>{
          reactiveRootData.curValue = {}; // no need to trigger redraw if we're gonna destroy it anyway
          currentTemplate = Blaze.renderWithData(Template.error404, {id: 22}, document.body);
          currentTemplateName = template;
        });
      }
    }else{ // just replace the data, same template
      reactiveRootData.set(data);
    }
  },
  reset: ()=>{
    var template = currentTemplate;
    if(template){
      if(template._domrange){
        Blaze.remove(template); // if it's rendered let's remove it right away
      }else{
        template.onViewReady(function(){ // if not let's remove it when it rendered
          Blaze.remove(template);
        });
      }

      currentTemplate = null;
      currentTemplateName = null;
    }
  },
}
