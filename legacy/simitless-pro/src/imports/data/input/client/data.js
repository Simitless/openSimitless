import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Data } from '/imports/tools/dataManager/client/data.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Types } from '/imports/database/collections/types.js';
import { LocalPerspectives, SavedPerspectives } from '/imports/database/collections/perspectives.js';
import { TransformModels } from '/imports/database/collections/transformModels.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import { Random } from 'meteor/random';
import { SimLog } from '/imports/tools/simlog.js';
import Users from '/imports/tools/users.js';
import { goToEditRecord, closeEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import Confirmation from '/imports/tools/client/confirmation/';
import parseOutHTML from '/imports/tools/parseOutHtml.js';
import loadCSSandPrint from '/imports/tools/loadCSSandPrint.js';
import rwindow from '/imports/tools/client/rwindow.js';
import '/imports/data/input/client/tools/wrapInputSpacers.js';
import '/imports/data/input/client/tools/preventTemplateReuse.js';
import '/imports/data/input/client/templates/createDataButton.js';
import '/imports/app/licence/client/licenceSnipet.js';
import '/imports/tools/client/templateImport/';
import '/imports/data/input/client/templates/titledData.js';
import '/imports/data/input/client/templates/filterExplain.js';
import '/imports/data/input/client/templates/manageDataRights.js';
import '/imports/app/client/appaccess.js';
import '/imports/security/client/noaccess.js';
import '/imports/components/client/loadingSentence.js';
import './data.html';
import './data.css';
import '/imports/style/textOverflow.css';
import '/imports/tools/client/popups/popups.css';

// console.log("LOAD data.js");

Template.dataListLoaderFromUrl.onCreated(function() {
  this.autorun(() => {
    if (Router.getParam('typeId')) {
      Meteor.subscribeTemplate(this, 'type.details', Router.getParam('typeId'));
    }
  });
});

Template.dataLoaderFromUrl.onCreated(function() {
  this.autorun(() => {
    Meteor.subscribeTemplate(this, 'data.details', Router.getParam('typeId'), Router.getParam('dataId'));
  });
});

Template.dataLoader.onCreated(function() {
  this.autorun(() => {
    const context = Template.currentData();
    Meteor.subscribeTemplate(this, 'data.details', context.type._id, context.dataId);
  });
});

Template.dataModalLoader.events({
  'click .event_closeModalQueryParams'(event, template) {
    stopEvent(event, template, this);
    const params = { type: null, data: null, mode: null };
    if (Router.getRouteName() != 'data.dataId') { params.tab = null; } // don't erase tab if the tab is from the underlying record
    Router.setQueryParam(params);
  },
  'click .event_goToFullPage'(event, template) {
    stopEvent(event, template, this);
    const currentTab = Router.getQueryParam('tab');
    Router.go(`/a/${Router.getParam('appUrlId')}/type/${Router.getQueryParam('type')}/data/${Router.getQueryParam('data')}`);
    Router.setQueryParam({ type: null, data: null, mode: null });
    Router.setQueryParam({ tab: currentTab });
  },
  'click .event_editDataToggle'(event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({ mode: (Router.getQueryParam('mode') == 'edit') ? 'view' : 'edit' });
  },
});

Template.data.helpers({
  buildSearch(type, selectMode, embedded, parent, listItAll) {
    // console.log("BUILD SEARCH", {type, selectMode, embedded, parent, listItAll});
    const searches = {
      fromUrl: Router.getQueryParam('search') && SavedPerspectives.findOne({ // get the query indicated search
        appId: type.appId, typeId: type._id, _id: Router.getQueryParam('search'), $or: [{ public: true }, { by: Meteor.userId() }],
      }),
      current: LocalPerspectives.findOne({ // get current search
        appId: type.appId, typeId: type._id, selectMode, embedded, parentId: parent && parent._id,
      }),
      defaultPrivate: SavedPerspectives.findOne({ // or the default user-created one
        appId: type.appId, typeId: type._id, by: Meteor.userId(), default: true, $or: [{ public: false }, { public: { $exists: false } }],
      }),
      defaultPublic: SavedPerspectives.findOne({ // or the default public one
        appId: type.appId, typeId: type._id, default: true, public: true,
      }),
      makeNew: { // or build one from scratch
        appId: type.appId, typeId: type._id, selectMode, embedded, parentId: parent && parent._id,
      },
    };

    // erase the search loading ID once it has been found (initial load might not have had the data yet, so we check if it was actually loaded)
    // erasing triggers a loop. ignare erasing, it will go away on navigating
    // Meteor.setTimeout(()=>{
    //   if(Router.getQueryParam('search') && searches[0]) Router.setQueryParam({search: null})
    // }, 5000);

    // console.log("searches found", searches);
    const search = searches.fromUrl || searches.current || searches.defaultPrivate || searches.defaultPublic || searches.makeNew;
    // (searches.fromUrl && _.omit(searches.fromUrl, '_id')) || (searches.current && _.omit(searches.current, '_id')) || (searches.defaultPrivate && _.omit(searches.defaultPrivate)) || (searches.defaultPublic && _.omit(searches.defaultPublic)) || searches.makeNew;

    if (search.skip) search.skip = parseFloat(search.skip); else search.skip = 0;
    if (search.limit) search.limit = parseFloat(search.limit); else search.limit = (type.pageSize || SystemFields.getDefaultPageSize(type.as) || FilterTools.DEFAULTPAGE.SIZE);

    // set or remove score sort based on search text presence
    if (search.text && search.text.length > 0) {
      if (_.isEqual(search.sort, FilterTools.defaultSortFilter)) search.sort = [['score', -1]];
    } else {
      search.text = '';
      if (search.sort) {
        search.sort = _.compact(search.sort.map((item) => {
          if (item[0] == 'score') return null;
          return item;
        }));
      }
    }

    if (!(search.sort && search.sort.length > 0 && !_.isEmpty(search.sort[0]))) search.sort = FilterTools.defaultSortFilter;
    if (!search.filter) search.filter = [];
    if (!search.group) search.group = [];
    if (!(search.columns && search.columns.length > 0)) search.columns = FilterTools.genDefaultColumns(type, !!parent && !listItAll);

    // add local context identifiers in case we search in local
    if (!search.selectMode) search.selectMode = selectMode;
    if (!search.embedded) search.embedded = embedded;

    // add callback method to save search
    search.update = (field, values) => {
      // console.log("UPDATE SEARCH REQUEST", field, values);
	    search[field] = values; // update
      LocalPerspectives.upsert({ _id: search._id || Random.id() }, _.omit(search, 'update')); // save
      if (Router.getQueryParam('search')) Router.setQueryParam({ search: null }); // clean up url search to enable reload
    };

    // console.log("BUILD SEARCH OBJECT", searches, search);
    return search;
  },
  breadcrumbParentsTypeDataPairs(typePrts, dataPrts) {
    const ret = [];
    if (typePrts && dataPrts) {
      for (let i = 0; i < typePrts.length; i++) {
        ret.push({ typeId: typePrts[i], dataId: dataPrts[i] });
      }
    }
    return ret;
  },
  getSubTypesTabs(subTypes) {
    return _.compact(subTypes.map((st) => st.tab && st));
  },
  getTreeBranchActive(tabQueryParam) {
    if (tabQueryParam) {
      const type = Types.findOne({ _id: tabQueryParam }, { fields: { prts: 1 } });
      if (type) {
        return _.union([type._id], type.prts || []);
      }
    }
  },
  getTabType(subTypesTab, activeTypes) {
    if (subTypesTab && subTypesTab.length > 0 && activeTypes && activeTypes.length > 0) {
      return _.find(subTypesTab, (type) => !!~activeTypes.indexOf(type._id));
    }
  },
  getOrders(typeSub) {
    SimLog.findIn(typeSub);
    return Types.find({ _id: { $in: typeSub }, as: 'order' }, { sort: { order: 1 } }).fetch();
  },
});

Template.data.events({
  // toolbar events
  'click .event_deleteMainData' (event, template) {
    stopEvent(event, template, this);
    const currentData = template.data.data;
    const currentType = template.data.type;
    const { typeId } = currentData;
    const { app } = template.data;

    const button = template.$('.event_deleteMainData');
    const prevButtonContent = deactivatebutton(button);

    new Confirmation({
      message: (currentData && !s.isBlank(currentData.displ)) ? Locale.translate('data_delete_confirm_value', { displ: currentData.displ }) : Locale.translate('data_delete_confirm'),
      title: Locale.translate('data_delete_confirm_title'),
      cancelText: Locale.translate('button_cancel'),
      okText: Locale.translate('button_delete'),
      success: false, // whether the button should be green or red
    }, (result) => {
      if (result) {
        if (currentData.prts && currentData.prts.length > 0) {
          const parentData = DataManager.getCollection(currentType.prts[currentType.prts.length - 1]).findOne({ _id: currentData.prts[currentData.prts.length - 1] });
          if (parentData) {
            if (Router.getQueryParam('data')) {
              const parentType = Types.findOne({ _id: parentData.typeId });
              goToEditRecord({
                app,
                type: parentType,
                dataId: parentData._id,
                mode: Router.getQueryParam('mode') || (parentType && parentType.popMode) || 'view',
                tab: currentType.tab ? currentType._id : null,
              });
            } else {
              Router.go(`/a/${app.urlid}/type/${parentData.typeId}/data/${parentData._id}`);
            }
          } else if (Router.getQueryParam('data')) {
            closeEditRecord();
          } else {
            Router.go(`/a/${app.urlid}/type/${typeId}`);
          }
        } else if (Router.getQueryParam('data')) {
          closeEditRecord();
        } else {
  					Router.go(`/a/${app.urlid}/type/${typeId}`);
        }
        // move away fist, then delete, this avoids some reactive re-rendering
        Meteor.callWithLock('deleteData', currentData.typeId, currentData._id, processErrorLoc(155));
      } else {
        reactivatebutton(button, prevButtonContent);
      }
    });
  },
  'click .event_printPage' (event, template) {
    stopEvent(event, template, this);
    loadCSSandPrint();
  },
  'click .event_doNothing' (event, template) {
    stopEvent(event, template, this);
  },
  async 'click .event_dummySave' (event, template) {
    stopEvent(event, template, this);
    const { default: toastr } = await import('/imports/tools/client/toastr.js');
    if (Router.isConnected()) {
      toastr.success(
        `${Locale.translate('confirm_saved')
        } ${Locale.translate('last_saved_on_date_by_user', { date: formatDate(template.data.data.mod, 'LLLL'), user: Users.getUsername(template.data.data.modby) })}`,
        Locale.translate('confirm_saved_title'),
      );
    } else {
      toastr.warning(Locale.translate('awaiting_connection'));
    }
  },
  async 'click .event_popupinfo'(event, template) {
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.infoPopup(template.data.data, template.data.type, template.data.app); // object, type, app
    template.$('.dropdown-menu.show').removeClass('show');
  },
  async 'click .event_popuphelp'(event, template) {
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.helpPopup(template.data.data, template.data.type, template.data.app); // object, type, app
    template.$('.dropdown-menu.show').removeClass('show');
  },
  async 'click .event_popupqr'(event, template) {
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.qrPopup(); // object, type
    template.$('.dropdown-menu.show').removeClass('show');
  },

  async 'click .event_manageRights'(event, template) {
    stopEvent(event, template, this);
    const reactiveContext = new ReactiveVar(template.data);
    template.autorun(() => { reactiveContext.set(Template.currentData()); });
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.manageDataRights, {
      data: () => reactiveContext.get().data,
      width: 'medium',
      closeTxt: Locale.translate('done'),
    });
  },
  'click .event_goToTypeEdit'(event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({ edit: `type.${(template.data.type && template.data.type.prts && template.data.type.prts.length > 0 && template.data.type.prts[0]) || template.data.type._id}` });
    template.$('.dropdown-menu.show').removeClass('show');
  },
  'click .event_openParentsDetailsPopup'(event, template) {
    if (Router.getQueryParam('type')) {
      stopEvent(event, template, this);
      const type = this.typeParent;
      const dataId = this.dataParent._id;

      // if parent is open in main frame, dismiss popup otherwise, go there
      const keepPopup = Router.getRouteName() != 'data.dataId' || Router.getParam('dataId') != dataId || Router.getParam('typeId') != type._id;

      goToEditRecord({
        app: template.data.app,
        type: keepPopup && type || null,
        dataId: keepPopup && dataId || null,
        mode: keepPopup && (Router.getQueryParam('mode') || (type && type.popMode) || 'view') || null,
        tab: type.tab ? type._id : null,
      });
    }
  },
  'click .event_openParentsFooterDetailsPopup'(event, template) {
    if (Router.getQueryParam('type')) {
      stopEvent(event, template, this);
      const { typeId } = this;
      const { dataId } = this;
      const { type } = this;

      // if parent is open in main frame, dismiss popup otherwise, go there
      const keepPopup = (Router.getRouteName() != 'data.dataId') || (Router.getParam('dataId') != dataId) || (Router.getParam('typeId') != typeId);

      goToEditRecord({
        app: this.app,
        type: keepPopup && type || null,
        dataId: keepPopup && dataId || null,
        mode: keepPopup && (Router.getQueryParam('mode') || (type && type.popMode) || 'view') || null,
        tab: type.tab ? type._id : null,
      });
    }
  },
  'click .event_resetTab'(event, template) {
    stopEvent(event, template, this);
    // go to parent type of subtype if there is one as it would be the upper level tab selected
    Router.setQueryParam({ tab: template.data.type.tab ? template.data.type._id : null });
  },
  'click .event_setTab'(event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({ tab: this.subtype._id });
  },
  'click .event_openHistory'(event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({ history: `data_${template.data.type._id}.${template.data.data._id}` });
    template.$('.show').removeClass('show');
  },
});
