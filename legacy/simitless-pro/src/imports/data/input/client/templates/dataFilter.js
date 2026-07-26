import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { SystemFields } from '/imports/tools/systemfields.js';
import { Types } from '/imports/database/collections/types.js';
import { Random } from 'meteor/random';
import '/imports/tools/client/templateImport/';
import './dataFilter.html';
import './dataFilter.css';

//console.log("LOAD dataFilter.js");

Template.dataFilter.helpers({
  getFilter: function(filter, filterStep){
    return filter && _.findWhere(filter,{id: filterStep});
  },
   isAllReadonly: function(filters){
     for(let i = 0; i< filters.length; i++){
       if(!filters[i].ro){
         return false;
       }
     }
     return true;
   }
});

Template.dataFilter.events({
  'click .event_removeBlock': function(event, template){
    stopEvent(event, template, this);

    //TODO check deletion confirmation message?

    const currentFilters = template.data.search.filter;
    const nodeToRemove = [template.data.filterStep];
    //build index of nodes and sub-nodes to delete
    for(let i = 0; i < nodeToRemove.length; i++){
      let currentNode = _.findWhere(currentFilters, {id: nodeToRemove[i]});

      if(currentNode && currentNode.sub){
        for(let j=0; j< currentNode.sub.length; j++){
          nodeToRemove.push(currentNode.sub[j]);
        }
      }
    }

    //build new array of filters but without the nodes to remove
    const newFilters = [];
    for(let i = 0; i < currentFilters.length; i++){
      if(nodeToRemove.indexOf(currentFilters[i].id) < 0){
        const newNode = currentFilters[i];
        newNode.sub = _.difference(newNode.sub, nodeToRemove);
        if(newNode.sub && newNode.sub.length <= 0) delete newNode.sub;
        newFilters.push(newNode);
      }
    }

    template.data.search.update("filter", newFilters);
  },
  'click .event_toggleBlock': function(event, template) {
    stopEvent(event, template, this);
    const filters = template.data.search.filter;

    for(let i = 0; i < filters.length; i++){
      if(filters[i].id == template.data.filterStep){
        if(filters[i].op =="$and") filters[i].op = "$or";
        else if(filters[i].op =="$or") filters[i].op = "$and";
      }
    }

    template.data.search.update("filter", filters);
  },
});

Template.dataFilterAddDropdown.helpers({
  defaultOp: function(as){
    const systField = SystemFields.getFieldType(as);
    return _.first(systField.filter, systField.filter_default_num).map(function(f){return f.mongo_op;});
  },
});


Template.dataFilterAdd.events({
  'click .event_addFilter': function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show'); //$('.dropdown-menu.show') ??
    let currentFilters = template.data.search.filter;

    if(!currentFilters || (currentFilters && currentFilters.length == 0)) {
      currentFilters = [{
        id: "start",
        op: "$and",
        sub: []
      }];
    }

    const linkType = Types.findOne({_id: template.data._id});
    for(let i = 0; i< template.data.mongo_ops.length; i++){
      const newId = "filt"+Random.id();

      currentFilters.push({
        id: newId,
        op: template.data.mongo_ops[i],
        type: template.data._id,
        val: (linkType && linkType.defaultVal)? linkType.defaultVal: "",
      });

      for(let j = 0; j< currentFilters.length; j++){
        if(currentFilters[j].id == template.data.filterStep){
          if(!currentFilters[j].sub) currentFilters[j].sub = [];
          currentFilters[j].sub.push(newId);
          break;
        }
      }
    }

    template.data.search.update("filter", currentFilters);
  }
});

Template.dataFilterAddBlock.helpers({
});

Template.dataFilterAddBlock.events({
  'click .event_addBlockFilter': function(event, template){
    stopEvent(event, template, this);
    template.$('.show').removeClass('show'); //$('.dropdown-menu.show') ??
    let currentFilters = template.data.search.filter;

    if(!currentFilters || (currentFilters && currentFilters.length == 0)) {
      currentFilters=[{
        id: "start",
        op: template.data.mongo_op,
        sub: []
      }];
    }else{
      const newId = "filt"+Random.id();
      currentFilters.push({
        id: newId,
        op: template.data.mongo_op,
      });

      for(let i = 0; i< currentFilters.length; i++){
        if(currentFilters[i].id == template.data.filterStep){
          if(!currentFilters[i].sub){
            currentFilters[i].sub = [newId];
          }else{
            currentFilters[i].sub.push(newId);
          }
          break;
        }
      }

    }
    template.data.search.update("filter", currentFilters);
  }
});


Template.dataFilterItem.helpers({
  getFilterStepContent: function(filter, filterStep){
    return filter && _.findWhere(filter,{id: filterStep});
  },
  filterText: function(filterStep){
    // console.log("filterText as", filterStep);
    let subTypeAs;
    if(filterStep.type == 'mod') subTypeAs = "date";
    else if(filterStep.type == 'modby') subTypeAs = "objectselect";
    else if(filterStep.type == 'on') subTypeAs = "date";
    else if(filterStep.type == 'by') subTypeAs = "objectselect";
    else if(filterStep.type == 'displ') subTypeAs = "text";
    else {
      subTypeAs = Types.findOne({ _id: filterStep.type}).as;
    }
    return SystemFields.getFilterOperatorName(_.findWhere(SystemFields.getFieldType(subTypeAs).filter,{mongo_op: filterStep.op}).operator);
  },
  filterIcon: function(filterStep){
    let subTypeAs;
    if(filterStep.type == 'mod') subTypeAs = "date";
    else if(filterStep.type == 'modby') subTypeAs = "objectselect";
    else if(filterStep.type == 'on') subTypeAs = "date";
    else if(filterStep.type == 'by') subTypeAs = "objectselect";
    else if(filterStep.type == 'displ') subTypeAs = "text";
    else {
      subTypeAs = Types.findOne({ _id: filterStep.type}).as;
    }
    const filter = _.findWhere(SystemFields.getFieldType(subTypeAs).filter,{mongo_op: filterStep.op});
    return (filter.fa_icon)? "<i class=\""+filter.fa_icon+"\"></i>" : filter.char_icon;
  },
  filterName: function(filterStep){
    let subTypeAs;
    if(filterStep.type == 'mod') subTypeAs = "date";
    else if(filterStep.type == 'modby') subTypeAs = "objectselect";
    else if(filterStep.type == 'on') subTypeAs = "date";
    else if(filterStep.type == 'by') subTypeAs = "objectselect";
    else if(filterStep.type == 'displ') subTypeAs = "text";
    else { subTypeAs = Types.findOne({ _id: filterStep.type}).as; }
    const filter = _.findWhere(SystemFields.getFieldType(subTypeAs).filter,{mongo_op: filterStep.op});
    return Locale.translate("fields_operator_"+filter.operator);
  },
  columnName: function(app, filterStep){
    const colId = filterStep.type;
    if(colId == 'mod') return Locale.translate('default_column_mod');
    else if(colId == 'modby') return Locale.translate('default_column_modby');
    else if(colId == 'on') return Locale.translate('default_column_on');
    else if(colId == 'by') return Locale.translate('default_column_by');
    else if(colId == 'displ') return Locale.translate('default_column_displ');
    else { return Locale.field(Types.findOne({ _id: colId}), 'name', app); }
  },
  availableFilterOperator: function(filterStep){
    const colId = filterStep.type;
    if(colId == 'mod') return SystemFields.getFieldType("date").filter;
    else if(colId == 'modby') return SystemFields.getFieldType("objectselect").filter;
    else if(colId == 'on') return SystemFields.getFieldType("date").filter;
    else if(colId == 'by') return SystemFields.getFieldType("objectselect").filter;
    else if(colId == 'displ') return SystemFields.getFieldType("text").filter;
    else {
      const subType = Types.findOne({ _id: colId});
      return SystemFields.getFieldType(subType.as).filter;
    }
  },
  getSubTypeAs: function(filterStep){
    let subTypeAs;
    if(filterStep.type == 'mod') subTypeAs = "date";
    else if(filterStep.type == 'modby') subTypeAs = "objectselect";
    else if(filterStep.type == 'on') subTypeAs = "date";
    else if(filterStep.type == 'by') subTypeAs = "objectselect";
    else if(filterStep.type == 'displ') subTypeAs = "text";
    else { subTypeAs = Types.findOne({ _id: filterStep.type}).as; }
    return subTypeAs;
  },
  searchTemplateData: function(app, type, search, filterStepId, filterStep){
    let subType;
    if(filterStep.type == 'mod') subType = {as: "date"};
    else if(filterStep.type == 'modby') subType = {as: "objectselect"};
    else if(filterStep.type == 'on') subType = {as: "date"};
    else if(filterStep.type == 'by') subType = {as: "objectselect"};
    else if(filterStep.type == 'displ') subType = {as: "text"};
    else { subType = Types.findOne({ _id: filterStep.type}); }

    return {
      app: app,
      type: type,
      search: search,
      filterStep: filterStepId,
      ro: !!filterStep.ro,
      filterType: subType,
      filterVal: filterStep.val,
    };
  }
});

Template.dataFilterItem.events({
  'click .event_removeFilter': function(event, template){
    stopEvent(event, template, this);
    const currentFilters = template.data.search.filter;
    const nodeToRemove = [template.data.filterStep];

    //build index of nodes and sub-nodes to delete
    for(let i = 0; i < nodeToRemove.length; i++){
      let currentNode = _.findWhere(currentFilters, {id: nodeToRemove[i]});
      if(currentNode && currentNode.sub && currentNode.sub.length > 0){
        for(let j=0; j< currentNode.sub.length; j++){
          nodeToRemove.push(currentNode[j]);
        }
      }
    }

    //build new array of filters but without the nodes to remove
    const newFilters = [];
    for(let i = 0; i < currentFilters.length; i++){
      if(nodeToRemove.indexOf(currentFilters[i].id) < 0){
        const newNode = currentFilters[i];
        newNode.sub = _.difference(newNode.sub, nodeToRemove);
        if(newNode.sub && newNode.sub.length <= 0) delete newNode.sub;
        newFilters.push(newNode);
      }
    }

    template.data.search.update("filter", newFilters);
  }
});

Template.dataFilterChangeOperator.helpers({
  operatorIcon: function(newOperator){
    return (newOperator.fa_icon)? "<i class=\""+newOperator.fa_icon+" fa-fw\"></i>" : "<span class='font-size:1.1em'>"+newOperator.char_icon+"</span>";
  }
});

Template.dataFilterChangeOperator.events({
  'click .event_changeOperator': function(event, template){
    stopEvent(event, template, this);
    $('.dropdown-menu.show').removeClass('show'); // $('.dropdown-menu.show') ?? // template '.show ?? '
    const currentFilters = template.data.search.filter;

    for(let i = 0; i< currentFilters.length; i++){
      if(currentFilters[i].id == template.data.filterStep){
        currentFilters[i].op = template.data.newOperator.mongo_op;
        break;
      }
    }

    template.data.search.update("filter", currentFilters);
  },
});
