import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { AppViewsEvents } from './appViewsEvents.js';
import { Quotas } from '/imports/tools/quotas/';
import { Random } from 'meteor/random';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Landings, LandingsPublished } from '/imports/database/collections/landings.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import './listsInBoxes.html';
import '/imports/style/glowBox.css';
import '/imports/style/tiled-wall.css';

//console.log("LOAD listsInBoxes.js");

Template.listsInBoxes.events(_.extend({
  'click .event_goToAppEditType': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "type"});
  },
},AppViewsEvents));


Template.listTypeInBox.onCreated(function(){
  this.publicationId = "typeBox_"+Random.id();
  Meteor.subscribeTemplate(this, "type.data.list",
    this.publicationId, // publicationId
    this.data.type._id, //typeId
    (this.data.parent && this.data.parent._id) ? this.data.parent._id : null, // parentId
    null, //text
    null, //ids
    null, //skip
    5, //limit
    null, //sort
    null, // filters
    Locale.getLanguage() //lang
  );
});

Template.listTypeInBox.helpers({
  getData: (type)=>{
    return DataManager.getCollection(type._id).find({
      typeId: type._id,
      [Template.instance().publicationId]: true
    }, {
      sort: FilterTools.defaultSortFilter,
      limit: 5
    }).fetch();
  }
});


Template.listsInBoxes_options.onRendered(function(){
  //options: http://silviomoreto.github.io/bootstrap-select/options/
  // this.$('.selectpicker').selectpicker();  // -> build by default by npm package
	//
  this.autorun(()=>{
    const context = Template.currentData();
		// need to wait a second so that the "select" element on the page actually refreshes itself from the data.
		// Then, selectpicker takes the data from there
    Meteor.setTimeout(() => {
			const picker = this.$('.selectpicker');
			if(picker){
				if(Meteor.isMobile){
			    picker.selectpicker('mobile');
			  }

				picker.selectpicker('render');
				picker.selectpicker('refresh');
			}
    }, 1000);
  });
});

const allowedBinaryOptions = ['noMod', 'noLegal'];
Template.listsInBoxes_options.events({
  'click .event_toggleOption': function(event, template){ //data
    stopEvent(event, template, this);
    console.log("event", event, template);
    const option = event.target.dataset.option;
    if(~allowedBinaryOptions.indexOf(option)){ // if is allowed, else ignore (modified code on client?!)
      const viewSettings = template.data.view;
      viewSettings[option] = !viewSettings[option];
      template.data.update(viewSettings);
    }
  },
  'change .event_hideTypes': function(event, template){
    stopEvent(event, template, this);

    const viewSettings = template.data.view;
    viewSettings.hideTypes = template.$(event.target).val();
    template.data.update(viewSettings);
  },
});
