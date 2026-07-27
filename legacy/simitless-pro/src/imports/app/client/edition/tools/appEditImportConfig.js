import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import './appEditImportConfig.html';
import './appEditImportConfig.css';
import { importAppFromArchive } from '/imports/app/client/edition/tools/appImporter.js';
import rwindow from '/imports/tools/client/rwindow.js';

const dataFields = [
  // {{#if field.i18nEnabled}}
  //   {{Locale.field item 'name'}}
  // {{else}}
  //   {{either item.name item.title item.key '-'}}
  // {{/if}}

  {key: "product", variable: "Products", i18nEnabled: true},
  {key: "productsub", variable: "ProductSub", i18nEnabled: true},

  {key: "graphs", variable: "Graphs", i18nEnabled: false},
  {key: "graphseries", variable: "GraphSeries", i18nEnabled: false},

  {key: "dashboards", variable: "Dashboards", i18nEnabled: false},
];


Template.appEditImportConfig.helpers({
  getDataFields: ()=>{ return dataFields;},
});

Template.appEditImportConfig.events({
  'change .event_toggleAll': function(event, template) {
		stopEvent(event, template, this, false, true);
    const newValue = event.target.checked; // value has been changed by click already
    const checkboxes = template.$("input[type=checkbox]:not('.target_noToggle')")
      .not('.event_toggleAll')
      .each( (index, checkbox) => { checkbox.checked = newValue} );
    event.target.checked = newValue;
  },
  'change .event_toggleOne': function(event, template) {
		stopEvent(event, template, this, false, true);
    template.$('.event_toggleAll')[0].checked = false;
    const childrens = template.$(event.target.parentElement).find('input[type=checkbox]')
    const newValue = event.target.checked;
    childrens.each( (index, checkbox) => { checkbox.checked = newValue} );
    if(event.target.parentElement.parentElement && event.target.parentElement.parentElement.parentElement){
      const siblings = template.$(event.target.parentElement.parentElement).find('input[type=checkbox]');
      let parentValue = false;
      siblings.each((index, sibling)=>{ if(sibling.checked) parentValue = true }); // this could be run-optimized with a for loop that stops when one is found
// list-group-item
      template.$(event.target.parentElement.parentElement.parentElement).find('input[type=checkbox]').first()[0].checked = parentValue;
    }
  },
  'submit .event_importSettingsFromFile': async function(event, template) {
		stopEvent(event, template, this);
    const filteredStructure = {};
    const { DottedFields } = await import('/imports/tools/dottedFields.js');
    const structure = template.data.structure;
		event.target.importable.forEach((v)=>{
      if(v.checked){
        const val = DottedFields.get(structure, v.value);
        if(val){
          DottedFields.set(filteredStructure, v.value, val);
        }
      }
    });
    const meta =  template.data.meta;

    const progress = new ReactiveVar(0),
          status = new ReactiveVar('');

    const {default: progressPopup} = await import('/imports/tools/client/progressPopup/');

    template.data.close();

    // no waiting, just track with progress reactive vars and display on progress bar
    /*don't await*/ progressPopup(()=>{
      return {progress: progress.get(), status: status.get()};
    }, /*autoCloseOn100:*/ true);

    // if(event.target.clear.checked){
    //   status.set("Clearing app content prior to importing");
    //   await Meteor.callWithLockAsync("deleteApplicationContent", template.data.app._id);
    //   status.set("");
    // }
    // go to type view if there are types to import
    if(filteredStructure.types && _.keys(filteredStructure.types).length) Router.setQueryParam({edit: "type"});

    const datatypes = await importAppFromArchive(template.data.app, template.data.meta, filteredStructure, template.data.files, progress, status);

    Router.go(`/a/${template.data.app.urlid}`);

    if(!Meteor.isMobile){
      const { Tours } = await import('/imports/app/tools/client/tours/');
      // show a tour
      const showAppTour = {
        id: "app-model-built",
        steps: [
          {
            title: Locale.translate('template_tour_change_title'),
            content: Locale.translate('template_tour_change'),
            target: ".tour_newApp_edit",
            placement: rwindow.screen('lte','small')? 'bottom': 'left',
          },
          {
            title: Locale.translate('template_tour_data_title'),
            content: Locale.translate('template_tour_data'),
            target: ".tour_newApp_data",
            placement: "bottom",
          },
        ]
      }

      console.log("TOUR INITIALIZATION, datatypes created", datatypes);
      if(datatypes && datatypes.length > 0){
        SimLog.findIn(datatypes);
        Types.find({_id: {$in: datatypes}}, {fields: {_id: 1, i18n: 1}, sort: {order: 1}}).fetch().forEach((stepData)=>{
          const desc = Locale.field(stepData, 'desc', template.data.app);
          if(desc && !_.isEmpty(desc)){
            showAppTour.steps.push({
              title: Locale.field(stepData, 'name', template.data.app),
              content: desc,
              target: "#typelistinglink_"+stepData._id,
              placement: 'bottom',
            });
          }
        });
      }

      showAppTour.steps.push({
        title: Locale.translate('template_tour_people_title'),
        content: Locale.translate('template_tour_people'),
        target: ".tour_newApp_edit",
        placement: rwindow.screen('lte','small')? 'bottom': 'left',
      });

      // display instructions on how to go edit it
      Meteor.setTimeout(()=> {
        SimLog.timeout(19);
        Tours.start(showAppTour);
      },2000);

      // await delay(1000);
    }
  },
});

Template.appEditImportConfigType.helpers({
  countFiles: (files, filterStart)=>{
    let count = 0;
    for (let fileName in files) {
      if (files.hasOwnProperty(fileName) && !fileName.endsWith('/') && fileName.startsWith(filterStart)) count ++;
    }
    return count;
  },
});
