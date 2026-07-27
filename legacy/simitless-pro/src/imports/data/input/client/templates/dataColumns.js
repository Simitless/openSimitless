import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { Types } from '/imports/database/collections/types.js';
import rwindow from '/imports/tools/client/rwindow.js';
import './dataColumns.html';

//console.log("LOAD dataColumns.js");

Template.dataColumns.onCreated(function() {
  this.hideColumnsExtended = new ReactiveVar(false);
});


Template.dataColumns.helpers({
  columnDisplayName: function(name, as){
    if(SystemFields.isInlinableObject(as)){ //TODO make that generic or remove the text altogether
      return name + " <small>("+Locale.translate('columns_number_of_records')+")</small>";
    }else{
      return name;
    }
  },
  parentName: function(app, parent){
    if(parent){
      return Locale.field(parent, 'name', app) + " <small>("+Locale.translate('columns_parent_records')+")</small>";
    }
    return Locale.translate('columns_parent_records');
  },
  isDefaultName: function(name, id, defaultColumns){
    if(defaultColumns && !!~defaultColumns.indexOf(id)){
      return '<span style="margin-right: 40px;">' + name + '</span> <i class="fas fa-asterisk" title="'+Locale.translate('columns_default_fields')+'" style="color:grey; position: absolute; right: 20px;"></i>';
    } else {
      return name;
    }
  }
});

Template.dataColumns.events({
  'click .event_addAllStandardColumns': function(event, template){
    stopEvent(event, template, this);
    // $('.show').removeClass('show');
    template.data.search.update("columns", _.union(template.data.search.columns? template.data.search.columns: [], ["displ","on","by","mod","modby"]));
  },
  'click .event_removeAllStandardColumns': function(event, template){
    stopEvent(event, template, this);
    // $('.show').removeClass('show');
    template.data.search.update("columns", _.difference(template.data.search.columns? template.data.search.columns: [], ["displ","on","by","mod","modby"]));
  },
  'click .event_addAllObjectColumns': function(event, template){
    stopEvent(event, template, this);
    // $('.show').removeClass('show');
    template.data.search.update("columns", _.union(template.data.search.columns? template.data.search.columns: [], template.data.type.sub));
  },
  'click .event_removeAllObjectColumns': function(event, template){
    stopEvent(event, template, this);
    // $('.show').removeClass('show');
    const columns = _.difference(template.data.search.columns? template.data.search.columns: [], template.data.type.sub);
    if(columns.length == 0) columns.push("displ"); // if nothing is left, add displ at least so that default does not kick in and cancel any effect
    template.data.search.update("columns", columns);
  },
  'click .event_toggleHideExtended': function(event, template){
    stopEvent(event, template, this);
    template.hideColumnsExtended.toggle();
  }
});


Template.dataColumnAdd.events({
  'click .event_addRemoveColumn': function(event, template){
    stopEvent(event, template, this);
    // $('.show').removeClass('show');
    const newColumns = (template.data.search.columns)? template.data.search.columns: [];

    // search and remove existing versions of this column
    var addIt = true;
    for(let i = newColumns.length - 1; i >= 0; i--) {
      if(newColumns[i] === template.data._id) {
        newColumns.splice(i, 1);
        addIt  = false;
      }
    }

    // if it was not removed, the query was to add it.
    if(addIt) newColumns.push(template.data._id);

    template.data.search.update("columns", newColumns);
  }
});
