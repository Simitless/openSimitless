import { Meteor } from 'meteor/meteor';

// This is a list of the editable fields in the database. the use may update them using the 'updateSetting', 'addSetting' or 'removeSetting' method.
export const dbSchema = { // import { dbSchema } from '/imports/database/dbschema.js';
  TYPE:{
    //DISPLAYAS: 'as',
    Single:['name', 'order', 'desc', 'prts', 'unit', 'help', 'defVal', 'link', 'pageSize', 'tab', 'displ', 'displc', 'direct', 'override',
            'req', 'unique', 'nodb', 'notitle', 'noicon', 'nohistory', 'inlineedit', 'nogreen', 'noindic', 'noframe', 'forceWidth', 'noPad', 'addHr',
            'calc', 'initcalc', 'manualcalc', 'ro', 'barcode', 'openScreen', 'noTitleMain', 'noPrintBtn', 'noSearch', 'noBulk', 'noImportBtn', 'noExportBtn',
            'noViewSwitch', 'noColSelect', 'noRsltCount', 'noPageSize', 'noTreeBtn', 'noOpen', 'noSaveBtn', 'noNavFoot', 'noCreateFoot', 'noCopyFoot',
            'noFootCopyright', 'noTitleMenu', 'noTitleForm', 'mvDelBtn', 'noBacklinkDisplay', 'noBtnLabel', 'popupWidth',
            'hide', 'licence', 'constFilt', 'reqFilt', 'valFilt', 'values', 'labels', 'colors', 'popMode', 'linkcreate',
            'defRights', 'defRoleGroup', 'roleGroups', 'opts', 'formula',
            'opts.blockH', 'opts.imgH', 'opts.imgW', 'opts.nobar', 'opts.recent',
            'opts.showfullLink', 'opts.countdown', 'opts.hideNow', 'opts.columns', 'opts.hideDetails', 'opts.globalIncr', 'opts.numIncr', 'opts.upIncr',
            'opts.hideTZ', 'opts.icon', 'opts.valMax', 'opts.valMin', 'opts.step','opts.inlineAct','opts.trackable', 'opts.hideDefault',
            'opts.min', 'opts.max', 'opts.theme', 'opts.visual', 'opts.valTrue', 'opts.valFalse', 'opts.maxchar', 'opts.maxtags'],
    Array:['displ', 'direct', 'values', 'opts', 'opts.columns', 'defRights', 'defRoleGroup', 'formula', 'defVal'],
    hasIds: ['displ', 'displc', 'formula', 'defVal', 'constFilt', 'reqFilt', 'valFilt', 'direct', 'link'],
    importOmit: ['_id', 'model', 'modelOn', 'modelUse', 'modelQuota', 'orgId', 'appId', 'displ', 'displc', 'direct', 'calc', 'initcalc', 'manualcalc', 'formula', 'prts', 'sub'],
    i18n: [ 'name', 'desc', 'unit', 'help'],
  },
  DATA:{
    Single:['override', 'defRights', 'defRoleGroup', 'roleGroups'],
    Array:['defRights', 'defRoleGroup']
  },
  WORKSPACE:{
    Single:[
      'name', 'billUsr','wl', 'profile.address', 'profile.website', 'profile.support', 'lang', 'defRights', 'defRoleGroup', 'roleGroups',
      'billing.objUsage', 'billing.peakUsrs' ],
    Array:['appIds', 'defRights', 'defRoleGroup'],
    Stub:['billing.options'],
    HasStub: function(stub){
      for (let i = 0; i < DB.WORKSPACE.Stub.length; i++) {
        if(stub.lastIndexOf(DB.WORKSPACE.Stub[i],0)>=0)
          return true;
      }
      return false;
    }
    // DB.WORKSPACE.BILLING.OBJECTQUOTA, DB.WORKSPACE.BILLING.USERQUOTA,; //DB.WORKSPACE.BILLING.AVERAGEUSAGE
    // DB.WORKSPACE.PROFILE.INDUSTRIES, DB.WORKSPACE.PROFILE.OTHERADDRESSES, DB.WORKSPACE.PROFILE.DATADOMAINS
    //excluded from updatable: DB.WORKSPACE.CREATEDON, DB.WORKSPACE.CREATEDBY
  },
  USER:{
    Single:['username', 'profile.name', 'profile.phone', 'profile.bio', 'profile.employer', 'profile.position', 'profile.pref.email.info', 'profile.pref.email.help', 'profile.pref.email.notif', 'profile.lang'],
    Array:['profile.browserLang']
    // DB.USER.PREFERENCE.LANGUAGE,
    // DB.USER.PREFERENCE.DATEFORMAT, DB.USER.PREFERENCE.ACCESSIBILITY.SCREENREADER, DB.USER.PREFERENCE.ACCESSIBILITY.CONTRAST,
    // DB.USER.PREFERENCE.ACCESSIBILITY.BIGTEXT,
  },
  APPLICATION:{
    Single:[
      'name', 'desc', 'tags', 'howto', 'long','services', 'lang', 'langs', 'smtp', 'hasSmtp',
      'open', 'suggest', 'listed', 'showSale', 'showWf', 'showViz', 'nobread', 'nofoot', 'greyhead', 'wl', 'color',
      'passProtect', 'pass', 'passHint', 'passNoCase', 'market',
      'requireName', 'optionalName', 'requireEmail', 'optionalEmail', 'requirePhone', 'optionalPhone', 'addToWorkspace',
      'scss', 'css', 'view', 'licence', 'defRights', 'defRoleGroup', 'roleGroups'], // orgId
    Array:['dashboards', 'products', 'defRights', 'defRoleGroup', 'datatypes'],
    hasIds: ['datatypes', 'view', 'dashboards', 'products'],
    i18n: ['name', 'desc', 'tags', 'howto', 'long','services', 'passHint'],
  },
  DASHBOARD:{
    Single:['name'],
    Array:['graphs']
  },
  GRAPH:{
    Single:['title', 'graphType', 'dataCacheType', 'parentId', 'axes', 'typeId', 'sort', 'skip', 'limit', 'text', 'lang', 'ids', 'columns', 'filter', 'specificOptions', 'generalOptions'],
    Array:[ 'prts', 'series'],
    hasIds: ['typeId'],
  },
  GRAPHSERIES:{
    Single:['src', 'key', 'options'],
    Array:[],
  },
  WORKFLOW: {
    Single:['name', 'start', 'structVisible', 'end', 'next','trigger','active'],
    Array:['trigger'],
  },
  WORKFLOWSTEP: {
    Single:['next','name','stepType','selectType'],
    Array:['selectType'],
  },
  LANDING:{
    Single:['name','title','published','changed', 'name', 'image', 'graph', 'sectionTitle','sectionSubTitle','featureTitle','featureSubTitle','pricingTitle','pricingSubTitle', 'displaysection', 'sectionGraphID','displayfeatures', 'displaypricing', 'displayfaq', 'copyright'],
    Array:['features', 'faq'],
    i18n: ['name','title', 'sectionTitle','sectionSubTitle','featureTitle','featureSubTitle','pricingTitle','pricingSubTitle', 'displaysection', 'sectionGraphID','displayfeatures', 'displaypricing', 'displayfaq', 'copyright']
  },
  PRODUCT:{
    Single:['name','type','desc','full', 'avail', 'override'],
    Array:['roles'],
    i18n: ['name','desc','full'],
    // CURRENCY: 'currency',
    // PRICE: 'price',
    //DB.PRODUCT.CURRENCY,DB.PRODUCT.PRICE
  },
  getFields: function(type){ // type = DB.PRODUCT for example // usage: DB.getFields(DB.PRODUCT)
    var ret = [];
    for(let key in type){
      if(typeof type[key] == 'string')
        ret.push(type[key]);
    }
    return ret;
  },
};

for(let context of ['TYPE', 'APPLICATION']){
  dbSchema[context].Import  = _.difference(dbSchema[context].Single, _.union(dbSchema[context].hasIds, dbSchema[context].importOmit) || []);
  dbSchema[context].Creation = _.union(['undel','auto'], dbSchema[context].Import);
}

if(Meteor.isDevelopment){
  if(!global.DEV) global.DEV = {};
  global.DEV.dbSchema = dbSchema;
}
