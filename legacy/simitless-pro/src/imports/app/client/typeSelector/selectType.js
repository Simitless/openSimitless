import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { DataMigration } from '/imports/data/input/dataMigration.js';
import { deactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import Confirmation from '/imports/tools/client/confirmation/';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import './selectType.html';
import './selectType.css';
import '/imports/style/tiled-wall.css';

//console.log("LOAD selectType.js");

Template.selectTypeCard.events({
  'click .event_typeSelect': function (event, template) {
    stopEvent(event, template, this);
    const button = template.$(".event_typeSelect");
    const prevButtonContent = deactivatebutton(button);
    if (template.data.type.as != template.data.systemfield.code || (template.data.link && template.data.type.link != template.data.link._id)) {
      import('/imports/data/input/dataMigration.js').then(({ DataMigration })=>{
        const migration = !!((template.data.link && template.data.type.link != template.data.link._id) || DataMigration.isMigration(template.data.type.as, template.data.systemfield.code) || (template.data.systemfield.converters && template.data.systemfield.converters.to)); //TODO check quotas used with (template.data.parent.quotaUse > 0) &&
        const parentType = template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && Types.findOne({_id: template.data.type.prts[template.data.type.prts.length-1]}, {fields: {quotaUse: 1}});
        if((parentType && parentType.quotaUse > 0) && migration){
          const lossy = !!(DataMigration.isMigrationLossy(template.data.type.as, template.data.systemfield.code) || (template.data.systemfield.converters && template.data.systemfield.converters.to)); //TODO check quotas with (template.data.parent.quotaUse > 0) &&
          const linkChange = template.data.link && template.data.type.link != template.data.link._id;
          new Confirmation({
            message: (linkChange)? Locale.translate('type_migrate_confirm_linkChange') : ((lossy)? Locale.translate('type_migrate_confirm_lossy'): Locale.translate('type_migrate_confirm_not_lossy')),
            title: Locale.translate('type_migrate_confirm_title'),
            cancelText: Locale.translate('button_cancel'),
            okText: Locale.translate('type_migrate_button'),
            success: false // whether the button should be green or red
          }, function (result) {
            if (result) {
              Meteor.callWithLock("changeTypeDisplayAs", template.data.type._id, template.data.systemfield.code, template.data.link && template.data.link._id || null, processErrorLoc(48)); //typeId, asCode, linkId
            }
            template.data.container && template.data.container.data && template.data.container.data.close && template.data.container.data.close();
          });
        }else{
          Meteor.callWithLock("changeTypeDisplayAs", template.data.type._id, template.data.systemfield.code, template.data.link && template.data.link._id || null, processErrorLoc(49)); //typeId, asCode, linkId
          template.data.container && template.data.container.data && template.data.container.data.close && template.data.container.data.close();
        }
      });
    }else{
      template.data.container && template.data.container.data && template.data.container.data.close && template.data.container.data.close();
    }
  },
  'click .event_createNew': async function(event, template){
    stopEvent(event, template, this);
    template.$(event.target).html('<i class="fas fa-spinner fa-pulse"></i>');
    if(template.data.container && template.data.container.$)
      template.data.container.$('.event_createNew').removeClass('event_createNew').addClass('target_createNewDisabled disabled');

    const options = {appId: template.data.app._id, orgId: template.data.app.orgId};
    if(template.data.name) options.name = template.data.name;
    if(template.data.link) options.link = template.data.link._id;

    const typeAs = template.data.systemfield.code;
    try{
      const newTypeId = await Meteor.callWithLockAsync("createType",
        (template.data.parent)? template.data.parent._id: ((template.data.next)? template.data.next.prts[template.data.next.prts.length-1]: null),
        (template.data.next)? template.data.next._id: null,
        typeAs,
        options
      );

      if(!template.data.parent){ // show the new main type tree if there is one
        Router.setQueryParam({edit: "type."+newTypeId});
      }

      template.data.container && template.data.container.data && template.data.container.data.close && template.data.container.data.close();

      // now, propose type options for an easier setup
      const { Popups } = await import('/imports/tools/client/popups/')
      const {default: importModule} = await import('/imports/tools/client/templateImport/dynamicImportsRegistry.js');
      // console.log("importModule", importModule);

      await importModule((SystemFields.isFieldType(typeAs,'object')? 'object.': 'inputs.') + typeAs);

      if(template.data.systemfield.showInitSettings && Template["settings_"+typeAs]){
        await Popups.template(Template["settings_"+typeAs], {
          data: ()=>{
            return {
              app: Applications.findOne(template.data.app._id),
              type: Types.findOne(newTypeId),
            };
          },
          width: "medium",
          title: Locale.translate('type_edit_opts'),
          closeTxt: Locale.translate('continue')
        });
      }

    }catch(error){
      processError(error,50);
    }
  },
  'click .event_preSelectNewObject': function(event, template){
    stopEvent(event, template, this);
    template.$(event.target).html('<i class="fas fa-spinner fa-pulse"></i>');
    const newType = template.data.import.getFromObject("newType");
    newType.as = template.data.systemfield.code;
    template.data.import.setInObject({newType});
    template.data.container && template.data.container.data && template.data.container.data.close && template.data.container.data.close();
  },
  'click .event_preSelectNewField': async function(event, template){
    stopEvent(event, template, this);
    template.$(event.target).html('<i class="fas fa-spinner fa-pulse"></i>');
    const templateData = template.data;
    template.data.container && template.data.container.data && template.data.container.data.close && template.data.container.data.close();
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt({
      size: 'small',
      value: s.humanize(templateData.fieldName),
      title: '<i class="fas fa-database fa-fw"></i> '+Locale.translate('app_view_import_give_name'),
      backdrop: undefined,
      callback: (typeName) => {
        if (typeName) {
          const newSub = templateData.import.getFromObject("newSub") || {};
          newSub[templateData.fieldName] = {
            name: typeName,
            as: templateData.systemfield.code,
          }
          templateData.import.setInObject({newSub});
        }
      }
    });

  },
});
