import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Blaze } from 'meteor/blaze';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import loadCSSandPrint from '/imports/tools/loadCSSandPrint.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './popups.css';

export const Popups = { // import { Popups } from '/imports/tools/client/popups/'; //const { Popups } = await import('/imports/tools/client/popups/');
  infoPopup: async function(currentObject, currentType, currentApp){
		// const [{ SystemFields }, { DataManager }] = await Promise.all([
		// 	import('/imports/tools/systemfields.js'),
		// 	import('/imports/tools/dataManager/dataManager.js'),
		// ]);

    // const displayValue = ((currentObject)? ((SystemFields.isFieldType(currentType.as, "link"))? DataManager.getCollection(currentType.link).findOne({_id: currentObject[currentType._id]},{fields:{displ: 1, displc: 1}}).displ : currentObject[currentType._id] ) : "");
    const createdbyuser = Meteor.users.findOne({_id: ((currentObject)?currentObject:currentType).by})

    const typeName = Locale.field(currentType, 'name', currentApp);
    // const typeDesc = Locale.field(currentType, 'desc', currentApp);

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.dialog({
      message: "<div style='margin: 20px;'>"+ //((typeDesc)?typeDesc+"<br><hr>":"")+
        ((currentObject)? "<strong>"+Locale.translate('pop_info_data')+"</strong> #"+currentObject._id+"<br>"+
                          "<strong>"+Locale.translate('pop_info_data_created')+"</strong> "+currentObject.on+"<br>"+
                          "<strong>"+Locale.translate('pop_info_created_by')+"</strong> "+(createdbyuser && createdbyuser.profile && createdbyuser.profile.name)+" ("+(createdbyuser && createdbyuser.username)+")<br>"+
                          "<strong>"+Locale.translate('pop_info_modified_on')+"</strong> "+currentObject.mod+"<br>"+
                          ((global.showjsonpopup)? "<pre>"+JSON.stringify(currentObject, null, 2)+"</pre>":"")+"<br><hr>":"")+
        "<strong>"+Locale.translate('pop_info_type')+"</strong> #"+currentType._id+"<br>"+
        "<strong>"+Locale.translate('pop_info_type_created')+"</strong> "+currentType.on+"<br>"+
        "<strong>"+Locale.translate('pop_info_created_by')+"</strong> "+(createdbyuser && createdbyuser.profile && createdbyuser.profile.name)+" ("+(createdbyuser && createdbyuser.username)+")<br>"+
        "<strong>"+Locale.translate('pop_info_modified_on')+"</strong> "+currentType.mod+"<br>"+
        ((global.showjsonpopup)? "<pre>"+JSON.stringify(currentType, null, 2)+"</pre>":"") + "</div>",
      title: Locale.translate('pop_info_about')+" "+((currentObject)? typeName:Locale.translate('pop_info_type')+" "+typeName),
      backdrop : undefined
    });
  },
  helpPopup: async function(currentObject, currentType, currentApp){
    // const [{ SystemFields }, { DataManager }] = await Promise.all([
    //   import('/imports/tools/systemfields.js'),
    //   import('/imports/tools/dataManager/dataManager.js'),
    // ]);

    // const displayValue =  (currentObject)? (((SystemFields.isFieldType(currentType.as, "link"))? DataManager.getCollection(currentType.link).findOne({_id: currentObject[currentType._id]},{fields:{displ: 1, displc: 1}}).displ : currentObject[currentType._id] )): null;

    const typeName = Locale.field(currentType, 'name', currentApp);
    const typeDesc = Locale.field(currentType, 'desc', currentApp);

    // TODO add link to ask help from message or link to edit app descriptions
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.dialog({
      message: "<div style='margin: 20px;'>"+((typeDesc)? typeDesc+"<br>" : Locale.translate('pop_help_no_description'))+"</div>",
      title: Locale.translate('pop_help_about')+" "+((typeName)? typeName:Locale.translate('pop_help_type')+" "+currentType),
      backdrop : undefined,
      buttons: {
        // message: {
        //   label: "Ask for help",
        //   className: "btn-success",
        //   callback: function(){
        //     //TODO message for help
        //   }
        // },
        main: {
          label: Locale.translate('pop_help_label'),
          className: "btn-primary"
        }
      },
    });
  },
  qrPopup: async function(){
    // const [{ SystemFields }, { DataManager }, { Random }, QRCode] = await Promise.all([
    //   import('/imports/tools/systemfields.js'),
    //   import('/imports/tools/dataManager/dataManager.js'),
    //   import('meteor/random'),
    //   import('/node_modules/qrcode/build/qrcode.min.js')
    // ]);
    const [{ Random }, QRCode] = await Promise.all([
      import('meteor/random'),
      import('/node_modules/qrcode/build/qrcode.min.js')
    ]);

    const codeId = "qrcode_"+Random.id();
    const text = Router.getFullURL();
    // TODO add link to ask help from message or link to edit app descriptions
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.dialog({
      message: '<div class="text-center"><canvas id="'+codeId+'"></canvas><br><a href="'+text+'" class="text-small" target="_blank" rel="noopener">'+text+'</div>',
      title: Locale.translate('pop_qr'),
      backdrop : undefined,
      buttons: {
        // message: {
        //   label: "Ask for help",
        //   className: "btn-success",
        //   callback: function(){
        //     //TODO message for help
        //   }
        // },
        main: {
          label: Locale.translate('close'),
          className: "btn-primary"
        }
      },
    });
    await QRCode.toCanvas(document.getElementById(codeId), text, processErrorLoc());
  },
  alreadySaved: async function(){
    if(Router.isConnected()){
      const { bootbox } = await import('/imports/tools/client/bootbox.js');
      bootbox.confirm({
        size: "small",
        title: "<small class=\"float-left\">"+Locale.translate('already_saved_title')+"</small>",
        message: `<p class="text-center"><i class="far fa-save fa-2x text-success"></i> <i class="fas fa-exclamation fa-2x text-warning"></i> <br>${Locale.translate('already_saved')}</p>`,
        backdrop : undefined,
        buttons: {
          cancel: {
            label: '<i class="fas fa-times"></i>',
            className: 'btn-outline-secondary'
          },
          confirm: {
            label: '<i class="fas fa-print fa-lg text-success"></i> '+Locale.translate('print'),
            className: 'btn-outline-secondary'
          },
        },
        callback: function(result){
          if(result){
            Meteor.setTimeout(()=>{ loadCSSandPrint(); }, 300)
          }
        }
      });
    }else{
      const { bootbox } = await import('/imports/tools/client/bootbox.js');
      bootbox.confirm({
        size: "small",
        title: "<small class=\"float-left\">{{Locale.translate 'no_internet'}}</small>",
        message: `<p class="text-center"><i class="far fa-save fa-2x text-success"></i> <i class="fas fa-exclamation fa-2x text-warning"></i> <br>${Locale.translate('awaiting_connection')}</p>`,
        backdrop : undefined,
        buttons: {
          cancel: {
            label: '<i class="fas fa-times"></i>',
            className: 'btn-outline-secondary'
          },
        },
      });
    }
  },
  // comingsoonPopup: async function(){
  //   const { bootbox } = await import('/imports/tools/client/bootbox.js');
  //   bootbox.dialog({
  //     message: Locale.translate('pop_soon_message'),
  //     onEscape: true,
  //     backdrop : undefined,
  //     main: {
  //       label: Locale.translate('pop_soon_label'),
  //       className: "btn-primary"
  //     }
  //   });
  // },
  adminPopup: null,
  closeAdminPopup: null,
  adminCannotLeave: async function(options){
    let message = Locale.translate('pop_admin_cannot_leave_message');

    if(options && options.wsUrlId) message += "<p class='text-center'><a href='"+Router.currentLocale()+"/w/"+options.wsUrlId+"/?edit=workspace.users' onclick='global.closeAdminPopup && global.closeAdminPopup();' class='btn btn-primary'>"+Locale.translate('pop_admin_cannot_leave_show_workspace')+"</a></p>";
    if(options && options.appUrlId) message += "<p class='text-center'><a href='"+Router.currentLocale()+"/a/"+options.appUrlId+"?edit=users' onclick='global.closeAdminPopup && global.closeAdminPopup();' class='btn btn-primary'>"+Locale.translate('pop_admin_cannot_leave_show_application')+"</a></p>";

    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    Popups.adminPopup = bootbox.dialog({
      message: message,
      onEscape: true,
      backdrop : undefined,
      main: {
        label: Locale.translate('pop_admin_canot_leave_proceed'),
        className: "btn-primary"
      }
    });

    // setup a glabal callback for closing the popup
    global.closeAdminPopup = () => {
      if(Popups.adminPopup){
        Popups.adminPopup.modal('hide');
        Popups.adminPopup = null;
      }
      delete global.closeAdminPopup;
    };
  },
  template: async function(template, options = {}){ //await Popups.template
    let blazeview = null;
    let popup = null;
    const idkey = _.uniqueId('templateBootBoxModal_');

    const closeFunction = function(){
      if(_.isFunction(options.close)) options.close();
      if(blazeview)
        Blaze.remove(blazeview);
      if(popup)
        popup.modal('hide');
    };

    const settings = {
      message: "<div id='"+idkey+"' class='clearfix'></div>",
      className: "largeBootBox",
      onEscape: closeFunction,
      backdrop: ('backdrop' in options)? options.backdrop : undefined, // http://bootboxjs.com/documentation.html#bb-options
      callback: closeFunction,
    };

    if(options && options.title) settings.title = options.title;
    // if(options && options.message) settings.message = options.message;
    if(options && options.closeTxt) settings.buttons = { main: { label: options.closeTxt, className: "btn-primary", callback: closeFunction}};
    if(options && options.buttons) settings.buttons = options.buttons;
    if(options && options.width){
      if(options.width == "small") delete settings.className; // default large unless width: "small"
      else if(options.width == "medium") settings.className = "mediumBootBox"; // default large unless width: "small"
      else if(options.width == "xsmall") settings.className = "xsmallBootBox"; // default large unless width: "small"
    }
    if(options && options.onTop) settings.className = (settings.className || '')+" bootBoxOnTop";
    if(options && options.transparentBg) settings.className = (settings.className || '')+" transparentBootBox";
    if(options && options.customClass) settings.className = (settings.className || '') + " " + options.customClass;
    if(options && 'closeButton' in options) settings.closeButton = options.closeButton;

    // close open menus if any is opened
    $('.dropdown-menu.show').removeClass('show');

    settings.show = false;
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    popup = bootbox.dialog(settings);
    popup.on('shown.bs.modal', function() {popup.removeAttr('tabindex');}); // remove tabindex as it conflicts with other libraries (tinymce) and it is here mostly to enable the "esc" key to close modals, which we don't allow on the platform currently
    popup.modal('show');

    // data can be object or function (for reactivity)
    const data = (options && options.data)? options.data : {};

    if(!data.close){ // if a close item exists, don't add close callback
      if(_.isFunction(data)){ // wrap the reactive function if it's a function
        blazeview = Blaze.renderWithData(template, ()=>{
          const result = data();
          result.close = closeFunction;
          return result;
        }, $("#"+idkey)[0]);
      }else{ // otherwise, just add callback
        data.close = closeFunction;
        blazeview = Blaze.renderWithData(template, data, $("#"+idkey)[0]);
      }
    }else{
      if(Meteor.isDevelopment) console.warn("NO CLOSE", "close() function already exists, not overriding. This may cause the wrong popup to close if stacked.");
      blazeview = Blaze.renderWithData(template, data, $("#"+idkey)[0]);
    }

    return {
      popup : popup,
      template: blazeview,
      close: closeFunction,
    };
  },
};
