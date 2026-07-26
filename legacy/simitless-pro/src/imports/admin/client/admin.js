import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { SimLog } from '/imports/tools/simlog.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { Products, ProductSub } from '/imports/database/collections/products.js';
import { ErrorLogs } from '/imports/database/collections/errorlogs.js';
import { WebhooksLogs } from '/imports/database/collections/webhookslogs.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Invoices } from '/imports/database/collections/invoices.js';
import { Quotas } from '/imports/tools/quotas/';
import { HistorySessions } from '/imports/database/collections/usershistory.js';
import { EmailSent } from '/imports/database/collections/emailsent.js';
import { UserConnections } from '/imports/database/collections/userconnections.js';
import { PlatformStats } from '/imports/database/collections/platformstats.js';
import Users from '/imports/tools/users.js';
import { deactivatebutton, reactivatebutton } from '/imports/tools/client/deactivateButton.js';
import { Random } from 'meteor/random';
import Confirmation from '/imports/tools/client/confirmation/';
import { Prospects } from '/imports/database/collections/prospects.js';
import { UsersActions } from '/imports/database/collections/usersActions.js';
import { RolesFunctions } from '/imports/security/methodsRolesUsers.js';
import moment from '/imports/tools/client/momentWithLocale.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
// import useragent from 'useragent';
import '/imports/components/client/loadingSentence.js';
import '/imports/security/client/userRights.js';
import '/imports/security/client/checklogged.js';
import './admin.html';
import '/imports/style/squareButtons.css';
import '/imports/user/client/singleUserInfo.js';

import '/imports/tools/serverCode/client/'; // activate server code on the client when visiting admin routes only

//console.log("LOAD admin.js");

const defaultPageSize = 10;
const sortSeparator = '~';
const directionSeparator = '-';

function getSortParam(){
  const param = Router.getQueryParam('sort');
  return (param && param.length > 0 && _.compact(param.split(sortSeparator).map((v)=>{const s = v.split(directionSeparator); return (s && s.length == 2 && (s[1] == 'asc' || s[1] == 'desc') && s) || undefined;}))) || undefined;
}

function sortByEvent(event, template){
  stopEvent(event, template, this);
  const sort = getSortParam() || [];
  const eventValue = event.currentTarget.dataset && event.currentTarget.dataset.field && event.currentTarget.dataset.field.split(',');
  for (var v = 0; v < eventValue.length; v++) {
    let set = false;
    const val = eventValue[v];
    for (let i = 0; i < sort.length; i++) {
      if(sort[i] && sort[i][0] == val){
        set = true;
        if(sort[i][1] == 'asc'){
          sort[i][1] = 'desc'; // asc -> desc
        }else if(sort[i][1] == 'desc'){
          sort.splice(i, 1); // desc -> remove
        }
      }
    }
    if(!set){
      sort.push([val,'asc']); // nothing -> asc
    }

    if(sort && sort.length > 0){
      Router.setQueryParam({sort: sort.map((v)=>{return v.join(directionSeparator)}).join(sortSeparator)});
    }else{
      Router.setQueryParam({sort: null});
    }
  }
}

function sortFieldIndicator(fieldString){
  const fields = fieldString.split(',');
  const sortParam = getSortParam();
  if(fields && sortParam){
    for (let i = 0; i < fields.length; i++) {
      for (let j = 0; j < sortParam.length; j++) {
        if(sortParam[j][0] == fields[i]){
          if(sortParam[j][1] == 'asc'){
            return '<i class="fas fa-sort-up fa-xs ml-2"></i>';
          }else if(sortParam[j][1] == 'desc'){
            return '<i class="fas fa-sort-down fa-xs ml-2"></i>';
          }else{
            return '<i class="fas fa-sort fa-xs ml-2"></i>'; // should never be used !
          }
        }
      }
    }
  }
  return '<i class="fal fa-sort fa-xs ml-2"></i>';
}

// Template.registerHelper('userAgentParse', function(uaHeader){
//   if(uaHeader){
//     const ua = useragent.lookup(uaHeader);
//     return {
//       browser: `${ua.family} ${ua.major}`,
//       os: `${ua.os.family} ${ua.os.major}`,
//       device: (ua.device.family != "Other") && ua.device.toString() || 'Unlisted Device'
//     }
//   }else return {browser: '', os: '', device: ''};
// });


Template.simpleAdminPagination.helpers({
  defaultPageSize,
  // generates a page for every 3 number before and after current Page as well as for every 5 page after 0 and before maxPage, this is repeated for each factor 1,2,3,10,20,30,100,200,300
  genPages: (currentPage, maxPage)=>{
    const array = [];
    const maxFactor = maxPage.toString().length;
    for (var i = 0; i <= maxPage; i++) {
      for (var j = 0; j < maxFactor; j++) {
        if((Math.floor(i/Math.pow(10,j))*Math.pow(10,j) == i)){ // only if the current number matches the factor
          if((i <= (3*Math.pow(10,j)) || i >= (maxPage-(3*Math.pow(10,j))))){
            array.push(i); break; // set value and continue to next potential page
          }else{
            const distance = (currentPage > i)? currentPage - i : i - currentPage;
            if(distance < (3*Math.pow(10,j))){
              array.push(i); break; // set value and continue to next potential page
            }
          }
        }
      }
    }
    return array;
  }
});

Template.simpleAdminPagination.events({
  'click .event_previousPage': function (event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({
      skip: Math.max(0 , (Number.parseInt(Router.getQueryParam('skip'))||0) - (Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize)),
    });
  },
  'click .event_nextPage': function (event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({
      skip: (Number.parseInt(Router.getQueryParam('skip'))||0) + (Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize),
    });
  },
  'click .event_firstPage':function (event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({ skip: 0 });
  },
  'click .event_lastPage':function (event, template) {
    stopEvent(event, template, this);
    const pageSize = Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize;
    Router.setQueryParam({
      skip: Math.floor(template.data.maximum/pageSize)*pageSize,
    });
  },
  'click .event_clearSort': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({sort: null});
  },
  'click .event_goToPage': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({
      skip: event.target.value * (Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize),
    });
  },
  'click .event_changePageSize': function (event, template) {
    stopEvent(event, template, this);
    const limit = event.target.value;
    Router.setQueryParam({
      limit,
      skip: (Math.floor(Number.parseInt(Router.getQueryParam('skip'))||0)/limit)*limit, // make the skip a factor of limit to get the correct page
    });
  },
  'submit .event_searchTerm': function(event, template) {
    stopEvent(event, template, this);
    Router.setQueryParam({
      search: event.target.searchText.value || undefined,
    });
  },
});

Template.admininvoice.onCreated(function(){
  this.autorun(()=>{
    this.subscribe('admin-invoices-count',
      Router.getQueryParam('search'),
    );
  });
  this.autorun(()=>{
    this.subscribe('admin-invoices',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.admininvoice.helpers({
  sortFieldIndicator,
  defaultPageSize,
  invoices: function(){
    return Invoices.find({}, {sort: getSortParam() || { date: 1 } });
  }
});


Template.admininvoice.events({
	'click .event_openInvoice': async function (event, template) {
		stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.invoice, {data: this.invoice, width: "small"});
	},
  'click .event_sortBy': sortByEvent,
});

Template.adminInvoiceWorkspace.onCreated(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    this.subscribe('workspaceInvoiceName', context && context.invoice && context.invoice.customer);
  });
});

Template.adminInvoiceWorkspace.helpers({
  defaultPageSize,
  getWorkspaceName: function(invoice){
    console.log("getWorkspaceName", invoice.customer, invoice);
    var workspace = Workspaces.findOne({"stripe.id": invoice.customer});
    if(workspace){
      return workspace.name || Locale.translate('ws_name_placeholder');
    }else{
      var prodsub = ProductSub.findOne({"stripe.id": invoice.customer});
      if(prodsub){
        var workspace = Meteor.users.findOne({_id: prodsub.billUsr});
        if(workspace)
          return workspace.name || Locale.translate('ws_name_placeholder');
      }
    }
  }
});

Template.adminInvoiceProduct.onCreated(function(){
  this.autorun(()=>{
    const context = Template.currentData();
    this.subscribe('prodInvoiceName', context && context.invoice && context.invoice.customer);
  });
});

Template.adminInvoiceProduct.helpers({
  defaultPageSize,
  getProductName: function(invoice){
    var prodsub = ProductSub.findOne({"stripe.id": invoice.customer});
    if(prodsub){
      var prod = Products.findOne({_id: prodsub.prodId});
      if(prod)
        return Locale.field(prod, 'name', Applications.get(prod.appId));
    }
  }
});

Template.adminstats.onCreated(function(){
  this.withGuests = new ReactiveVar(false);

  this.subscribe('admin-sessions-count', undefined);
  this.subscribe('admin-invoices-count', undefined);
  this.subscribe('admin-apps-count', undefined);
  this.subscribe('admin-models-app-count', undefined);
  this.subscribe('admin-models-type-count', undefined);
  this.subscribe('admin-errors-count', undefined);
  this.subscribe('admin-webhooks-count', undefined);
  this.subscribe('admin-historySessions-count', undefined);
  this.subscribe('admin-emailSent-count', undefined);
  this.subscribe('admin-daystats-count', undefined);

  this.autorun(()=>{
    this.subscribe('admin-users-count-online', this.withGuests.get(), undefined);
    this.subscribe('admin-users-count', this.withGuests.get(), undefined);
  });

});


Template.adminstats.events({
  'click .event_toggleGuests': function(event, template){
    stopEvent(event, template, this);
    template.withGuests.toggle();
  },
});


Template.admindaystats.onCreated(async function(){
  this.autorun(()=>{
    this.subscribe('admin-daystats-count',
      Router.getQueryParam('search'),
    );
  });
  this.autorun(()=>{
    this.subscribe('admin-daystats',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
  this.todayStats = new ReactiveVar();
  this.todayStats.set(await Meteor.callAsync("computeStatsForDay", moment().toISOString()));
});

Template.admindaystats.helpers({
  sortFieldIndicator,
  defaultPageSize,
  dayStats: function(){
    return PlatformStats.find({}, {sort: getSortParam() || { day: -1 } });
  },
});

Template.admindaystats.events({
    'click .event_sortBy': sortByEvent,
    'click .event_refreshTodayStats': async function(event, template){
      stopEvent(event, template, this);
      template.todayStats.set(await Meteor.callAsync("computeStatsForDay", moment().toISOString()));
    }
});


Template.simitlessProspects.onCreated(function(){
  this.autorun(()=>{
    this.subscribe('admin-prospects-count',
      Router.getQueryParam('search'),
    );
  });
  this.autorun(()=>{
    this.subscribe('admin-prospects',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.simitlessProspects.helpers({
  sortFieldIndicator,
  defaultPageSize,
  prospects: function(){
    return Prospects.find({}, {sort: getSortParam() || { date: -1 } });
  },
});

Template.simitlessProspects.events({
  'click .event_sortBy': sortByEvent,
  'click .event_userInfoUser': async function (event, template) {
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.singleUserInfo, {data: {userId: this.prospect.user}, width: "medium"});
  },
  'click .event_userInfoBy': async function (event, template) {
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.singleUserInfo, {data: {userId: this.prospect.by}, width: "medium"});
  },
});

Template.simitlessUsersActions.onCreated(function(){
  this.autorun(()=>{
    this.subscribe('admin-usersactions-count',
      Router.getQueryParam('search'),
    );
  });
  this.autorun(()=>{
    this.subscribe('admin-usersactions',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.simitlessUsersActions.helpers({
  sortFieldIndicator,
  defaultPageSize,
  userActions: function(){
    return UsersActions.find({}, {sort: getSortParam() || { date: -1 } });
  },
});

Template.simitlessUsersActions.events({
  'click .event_sortBy': sortByEvent,
});



Template.adminrights.onCreated(function(){
  this.subscribe('admin-system-userrights', true); // TODO handle the case of disploying every user by subsribing with true
});


Template.adminrights.helpers({
  defaultPageSize,
  //user management helpers
  users: function(){
    return Meteor.users.find({ $or: [{ 'emails.address': { $regex: "@simitless.com", $options: 'i' } }, { "roles.simitless": { $exists: true } }] });
  },
});

Template.adminrights.events({
  'submit .event_addUserDirectly': function(event, template){
    stopEvent(event, template, this);
    if(event.target.username.value){
      Meteor.callWithLock("addRight", event.target.username.value, SystemRoles.defaults.simitless, 'simitless', processErrorLoc(1));
    }
  },
});

Template.userAdminRights.helpers({
  defaultPageSize,
  userStatusColor: function(user){
    if(user && user.emails && user.emails[0] && user.emails[0].verified){
      if(user.status && user.status.online){
        return "success";
      }else return "";
    }else return"danger";
  },
});

Template.adminServerFacts.onCreated(function(){
  this.stats = new ReactiveVar();

  this.intervalId = Meteor.setInterval(() => {
      Meteor.call("getStats", (error, stats)=>{
        if(!processError(error, 436))
        this.stats.set(stats)
      });
  }, 2500);
});

Template.adminServerFacts.helpers({
  defaultPageSize,
  objectToArray: function (factsRaw) {
    const factArray = [];
    _.each(factsRaw, function (value, name) {
      // if (name !== '_id')
        factArray.push({name, value});
    });
    return factArray;
  },
  layoutCPU: function(array1s, array5s, array15s, array1m){
    let ret = "";
    if(array1s && array5s && array15s && array1m){
      for (let i = 0; i < array1s.length; i++) {
        ret += "<tr><td>"+Math.round(array1s[i]*10000)/100+"%</td><td>"
            +Math.round(array5s[i]*10000)/100+"%</td><td>"
            +Math.round(array15s[i]*10000)/100+"%</td><td>"
            +Math.round(array1m[i]*10000)/100+"%</td></tr>"
      }
    }
    return ret;
  },
  layoutArrays: function(array){
    if(array)
      return "<ul>"+array.map((v)=>{ return "<li>"+v.join(": ")+"</li>"}).join("");+"</ul>";
  },
  secondsToDuration: function(seconds){
    const duration = moment.duration(seconds, 's');
    if(duration.asYears()> 1) return (Math.round(duration.asYears()*100)/100)+" d";
    if(duration.asMonths()> 1) return (Math.round(duration.asMonths()*100)/100)+" d";
    if(duration.asDays()> 1) return (Math.round(duration.asDays()*100)/100)+" d";
    if(duration.asHours()> 1) return (Math.round(duration.asHours()*100)/100)+" h";
    if(duration.asMinutes()> 1) return (Math.round(duration.asMinutes()*100)/100)+" m";
    else return (Math.round(duration.asSeconds()*100)/100)+" s";
  }
});

Template.adminServerFacts.onDestroyed(function(){
  Meteor.clearInterval(this.intervalId);
});


Template.adminapps.onCreated(function(){
  this.publicationId = "pub_"+Random.id();

  this.autorun(()=>{
    this.subscription = this.subscribe('admin-apps-count',
      Router.getQueryParam('search')
    );
  });

  this.autorun(()=>{
    this.subscription = this.subscribe('admin-apps-base',
      this.publicationId,
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
    this.subscription = this.subscribe('admin-apps',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.adminapps.helpers({
  sortFieldIndicator,
  defaultPageSize,
  getApps: function(publicationId){
    return Applications.find({[publicationId]: true},{sort: getSortParam() || { on: -1 } });
  },
  getWorkspace: function(wsId){
    return Workspaces.findOne(wsId);
  },
  percentUse: function(cquota, curr){
    const cp  = Math.round(curr/cquota*100);

    if(cp == 0)
      return "< 1%";
    else if(cp > 95)
      return "<span class='text-danger'>"+cp+"%</span>"
    else
      return cp + "%";
  },
});

Template.adminapps.events({
  'click .event_sortBy': sortByEvent,
  'click .event_userInfo': async function (event, template) {
  	stopEvent(event, template, this);
    if(this.billUsr){
      const { Popups } = await import('/imports/tools/client/popups/');
      await Popups.template(Template.singleUserInfo, {data: {userId: this.billUsr._id}, width: "medium"});
    }
  },
});

Template.adminmodels.events({
  'click .event_refreshModels': function(){
    Meteor.callWithLock("refreshModels", async function(error, result){
      if(!processError(error, 422)){
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success("Models cache refreshed successfully.");
      }
    });
  }
});

const modelsPagesize = 5;

Template.adminappsmodels.onCreated(function(){
  this.publicationId = "pub_"+Random.id();
  this.autorun(()=>{
    this.subscription = this.subscribe('admin-models-app-count',
      Router.getQueryParam('search'),
    );
  });
  this.autorun(()=>{
    this.subscription = this.subscribe('admin-models-app',
      this.publicationId,
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || modelsPagesize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.adminappsmodels.helpers({
  modelsPagesize,
  sortFieldIndicator,
  defaultPageSize,
  getModels: function(publicationId){
    return Applications.find({[publicationId]: true, model: true},{sort: getSortParam() || { modelUse: -1 }});
  },
  getTranslations: function(model, field){
    return _.keys(model.i18n).map((lang)=>{ return "<u>"+lang+"</u>: "+(Locale.field(model, field, null, lang) || "");}).join("<br>")
  },
  getAvailableKeys: function(i18n){
     return _.keys(i18n).join("<br>");
  },
});

Template.adminappsmodels.events({
  'click .event_sortBy': sortByEvent,
});

Template.admintypesmodels.onCreated(function(){
  this.publicationId = "pub_"+Random.id();
  this.autorun(()=>{
    this.subscription = this.subscribe('admin-models-type-count', // TODO check count should not need skip/limit and hence reruns
      Router.getQueryParam('search'),
    );
    this.subscription = this.subscribe('admin-models-type',
      this.publicationId,
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || modelsPagesize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.admintypesmodels.helpers({
  modelsPagesize,
  sortFieldIndicator,
  defaultPageSize,
  getModels: function(publicationId){
    return Types.find({[publicationId]: true, model: true},{sort: getSortParam() || { modelUse: -1 }});
  },
  getTranslations: function(model, field){
    return _.keys(model.i18n).map((lang)=>{ return "<u>"+lang+"</u>: "+(Locale.field(model, field, null, lang) || "");}).join("<br>")
  },
  getAvailableKeys: function(i18n){
     return _.keys(i18n).join("<br>");
  },
});

Template.admintypesmodels.events({
  'click .event_sortBy': sortByEvent,
});

Template.clientErrors.onCreated(function(){
  this.autorun(()=>{
    this.subscribe('admin-errors-count',
      Router.getQueryParam('search'),
    );
  });
  this.autorun(()=>{
    this.subscribe('admin-errors',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.clientErrors.helpers({
  sortFieldIndicator,
  defaultPageSize,
  errors: function(){
    return ErrorLogs.find({}, {sort: getSortParam() || { date: -1 } });
  },
});

Template.clientErrors.events({
  'click .event_deleteAllErrors': function(event, template){
    new Confirmation({
      message: "Are you sure?",
      title: "Confirm ALL errors deletion",
      cancelText: "Cancel",
      okText: "Ok",
      success: false, // whether the button should be green or red
    }, function (result) {
      if (result)
      Meteor.callWithLock("deleteAllError", processErrorLoc(2));
    });
  },
  'click .event_deleteError': function(event, template){
    stopEvent(event, template, this);
    Meteor.callWithLock("deleteError", this._id, processErrorLoc(3));
  },
  'click .event_sortBy': sortByEvent,
});

Template.adminWebhooks.onCreated(function(){
  this.autorun(()=>{
    this.subscribe('admin-webhooks-count',
      Router.getQueryParam('search'),
    );
  });
  this.autorun(()=>{
    this.subscribe('admin-webhooks',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.adminWebhooks.helpers({
  sortFieldIndicator,
  defaultPageSize,
  webhooks: function(){
    return WebhooksLogs.find({}, {sort: getSortParam() || { date: -1 } });
  },
});

Template.adminWebhooks.events({
  // 'click .event_deleteAllWebhooksCalls': function(event, template){
  //   new Confirmation({
  //     message: "Are you sure?",
  //     title: "Confirm ALL webhooks deletion",
  //     cancelText: "Cancel",
  //     okText: "Ok",
  //     success: false, // whether the button should be green or red
  //   }, function (result) {
  //     if (result)
  //     Meteor.callWithLock("deleteAllWebhooksCalls", processErrorLoc(562));
  //   });
  // },
  // 'click .event_deleteWebhooksCalls': function(event, template){
  //   stopEvent(event, template, this);
  //   Meteor.callWithLock("deleteWebhooksCalls", this._id, processErrorLoc(3));
  // },
  'click .event_sortBy': sortByEvent,
});

const refreshTime = new ReactiveVar(Date.now());
Template.historySessions.onCreated(function(){
  this.intervalId = Meteor.setInterval(()=>{
    refreshTime.set(Date.now());
  },5000);

  this.autorun(()=>{
    this.subscribe('admin-historySessions-count', Router.getQueryParam('search'));
  });

  this.autorun(()=>{
    this.subscribe('admin-historySessions',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});


Template.historySessions.helpers({
  sortFieldIndicator,
  defaultPageSize,
  sessions: function(){
    return HistorySessions.find({}, {sort: getSortParam() || { logOutTime: 1 } });
  },
  // { fieldId: 'city', key: 'geoData.city', label: 'City', hidden: false},
  // { fieldId: 'country_name', key: 'geoData.country_name', label: "Country", hidden: false},
  // { fieldId: 'country_code', key: 'geoData.country_code', label: "Country code", hidden: true},
  // { fieldId: 'latitude', key: 'geoData.latitude', label: "Latitude", hidden: true},
  // { fieldId: 'longitude', key: 'geoData.longitude', label: "Longitude", hidden: true},
  getDuration: function(startTime, logOutTime){
    const refresh = refreshTime.get();
    const duration =  moment.duration(moment(logOutTime).diff(moment(startTime)));
    if(duration.asHours()> 1) return ((logOutTime)?"":">")+(Math.round(duration.asHours()*100)/100)+" h";
    if(duration.asMinutes()> 1) return ((logOutTime)?"":">")+(Math.round(duration.asMinutes()*100)/100)+" m";
    else return ((logOutTime)?"":">")+(Math.round(duration.asSeconds()*100)/100)+" s";
  }
});

Template.historySessions.events({
  'click .event_sortBy': sortByEvent,
});

Template.historySessions.onDestroyed(function(){
  Meteor.clearInterval(this.intervalId);
});


const sessionsOrVisitors = new ReactiveVar(true)

Template.sessionsCounts.onCreated(function(){
  this.daysLength = new ReactiveVar(7); // use reactive var to store defaults if they are not provided
  this.offsetDays = new ReactiveVar(0);

  this.counterName = Random.id();
  this.previousDurationCounterName = Random.id();
  this.guestsCounterName = Random.id();

  // this.sessionsOrVisitors = new ReactiveVar(true);

  this.autorun(()=>{
    this.daysLength.set(Template.currentData().period || 7);
    this.offsetDays.set(Template.currentData().offset || 0);
  });

  this.autorun(()=>{
    this.subscribe("admin-historySessions-days-count",this.counterName, this.daysLength.get(),this.offsetDays.get());
    this.subscribe("admin-historySessions-days-count",this.previousDurationCounterName,this.daysLength.get(),this.offsetDays.get()+this.daysLength.get());
    this.subscribe("admin-historySessions-guests-days-count",this.guestsCounterName,this.daysLength.get(),this.offsetDays.get());
  });
});

import ReactiveMethod from '/imports/tools/reactiveMethod.js';

Template.sessionsCounts.helpers({
  sessionsOrVisitors,
  defaultPageSize,
  uniqueIPs: function(daysLength, offsetDays){
    return ReactiveMethod.call("uniqueIPSource", daysLength, offsetDays);
  }
});

Template.sessionsCounts.events({
  'click .event_toggleSessionsOrVisitors': function(event, template){
    stopEvent(event, template, this);
    console.log("toggleSessionsOrVisitors", sessionsOrVisitors);
    //template
    sessionsOrVisitors.toggle();
  }
});

Template.mailingList.onCreated(function (){
  const instance = this;
  instance.templateSelected = new ReactiveVar("termsAndConditionUpdate");
  instance.templateParams = new ReactiveVar();
  instance.autorun(() => {
    const templateSelected = instance.templateSelected.get();
    Meteor.callWithLock("getEmailTemplates", function(error, emailTemplatesList){
      var emailTemplate  = _.findWhere(emailTemplatesList, {name: templateSelected});
      if(emailTemplate){
        const params = ["userId"];
        params.push(...emailTemplate.params);
        instance.templateParams.set(params);
      }
    });
  });
});


Template.mailingList.helpers({
  defaultPageSize,
  emailTemplates: function(){
    return ReactiveMethod.call("getEmailTemplates");
  },
});

Template.mailingList.events({
  'change .event_templateSelection': function (event, template) {
    stopEvent(event, template, this);
    template.templateSelected.set(event.target.value);
  },
  'submit .event_emailSend': function(event, template){
    stopEvent(event, template, this);

    const button = template.$(".target_sendEmail");
    const prevButtonContent = deactivatebutton(button);

    const emailTemplateName = template.templateSelected.get();
    const params = template.templateParams.get();
    const paramsBuilt = _.object(params, _.map(params, function(p) {return event.target[p].value;}));

    Meteor.callWithLock("adminSendMail", emailTemplateName, paramsBuilt, async function (error, result) {
      if(!processError(error,4) && result) {
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success( s.humanize(emailTemplateName)+" has been sent to " + result,"Email sent");
        reactivatebutton(button, prevButtonContent);
      }
    });
  },
});


Template.mailingSent.onCreated(function(){
  this.autorun(()=>{
    this.subscribe('admin-emailSent-count',
      Router.getQueryParam('search'),
    );
    this.subscribe('admin-emailSent',
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.mailingSent.helpers({
  sortFieldIndicator,
  defaultPageSize,
  mails: function(){
    return EmailSent.find({}, {sort: getSortParam() || { on: -1 } });
  }
});

Template.mailingSent.events({
	'click .event_previewHtml': async function (event, template) {
		stopEvent(event, template, this);
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.dialog({
        title: this.subject,
        message: this.html,
        size: "large",
        backdrop: undefined,
    });
	},
  'click .event_previewText': async function (event, template) {
		stopEvent(event, template, this);
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.dialog({
        title: this.subject,
        message: this.text,
        size: "large",
        backdrop: undefined,
    });
	},
  'click .event_previewNotification': async function (event, template) {
    stopEvent(event, template, this);
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.dialog({
        title: "Notification Text",
        message: this.data.notification_text,
        // size: "large",
        backdrop: undefined,
    });
  },
  'click .event_sortBy': sortByEvent,
});

Template.adminUserList.onCreated(function () {
	this.withGuests = new ReactiveVar(false);
  this.publicationId = "pub_"+Random.id();

  this.autorun(()=>{
    this.subscribe('admin-users-count-online',
      this.withGuests.get(),
      Router.getQueryParam('search'),
    );
    this.subscribe('admin-users-count',
      this.withGuests.get(),
      Router.getQueryParam('search'),
    );
  });
  this.autorun(()=>{
    this.subscribe('admin-users', this.publicationId,
      this.withGuests.get(),
      Number.parseInt(Router.getQueryParam('skip')) || 0,
      Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
      Router.getQueryParam('search'),
      getSortParam()
    );
  });
});

Template.adminUserList.helpers({
  sortFieldIndicator,
  defaultPageSize,
  users: function(publicationId){
    return Meteor.users.find({[publicationId]: true}, {sort: getSortParam() || {createdAt: -1}});
  },
  countRoles: function (roles) {
    let count = 0;
    for (let k in roles) {
      if (roles.hasOwnProperty(k)) {
        ++count;
      }
    }
    return count;
  }
});

Template.adminUserList.events({
	'click .event_userInfo': async function (event, template) {
		stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.template(Template.singleUserInfo, {data: {userId: this.user._id}, width: "medium"});
	},
	'click .event_toggleGuests': function(event, template){
		stopEvent(event, template, this);
		template.withGuests.toggle();
	},
  'click .event_sortBy': sortByEvent,
});


function refreshCategories(langs, reactiveCategoriesStore){
  langs.forEach((lang)=>{
    Meteor.call("getModelsTags", lang, (error, tags)=>{
      if(!processError(error, 663) && tags){
        reactiveCategoriesStore.setInObject({[lang]: tags});
      }
    });
  });
}

function refreshJobs(langs, reactiveJobsStore){
  langs.forEach((lang)=>{
    Meteor.call("getJobsCategories", lang, (error, jobs)=>{
      if(!processError(error, 662) && jobs){
        reactiveJobsStore.setInObject({[lang]: jobs});
      }
    });
  });
}

Template.adminModelsTags.onCreated(function(){
  const template = this;

  template.hasChanged = new ReactiveVar(false);
  template.categories = new ReactiveVar({});
  template.jobs = new ReactiveVar({});
  template.selectedLang = new ReactiveVar(null);
  template.selectedJob = new ReactiveVar(null);
  template.baseLanguages = _.uniq(Locale.availableLanguages.map((lang)=>{ return lang.split("-")[0]}));

  refreshCategories(template.baseLanguages, template.categories);
  refreshJobs(template.baseLanguages, template.jobs);
});

// Template.adminModelsTags.helpers({
// });

Template.adminModelsTags.events({
  'click .event_refreshModels': function(event, template){
		stopEvent(event, template, this);
    Meteor.callWithLock("refreshModels", async function(error, result){
      if(!processError(error, 664)){
        const {default: toastr} = await import('/imports/tools/client/toastr.js');
        toastr.success("Models cache refreshed successfully.");
      }
    });
  },
  'change .event_selectLang': function(event, template){
		stopEvent(event, template, this);
    template.selectedLang.set(event.target.value);
    template.selectedJob.set(null);
  },
  'change .event_selectJob': function(event, template){
    stopEvent(event, template, this);
    template.selectedJob.set(event.target.value);
  },
  'click .event_createNewJob': async function(event, template){
    stopEvent(event, template, this);
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.prompt('New job name', function(result) {
      if (result && result.length > 0) {
        Meteor.callWithLock("saveJobCategories", template.selectedLang.get(), result, [], async function(error, result){
          if(!processError(error, 665)){
            Meteor.setTimeout(async ()=>{
              refreshJobs(template.baseLanguages, template.jobs);
              const {default: toastr} = await import('/imports/tools/client/toastr.js');
              toastr.success("Job created.");
              template.selectedJob.set(result);
            }, 1000);
          }
        });
      }
    });
  },
  'change .event_selectCategories': function(event, template){
		stopEvent(event, template, this);

    template.hasChanged.set(
      !_.isEqual(
        $(event.target).val(),
        template.jobs.get()[template.selectedLang.get()][template.selectedJob.get()]
      )
    );
  },
  'submit .event_saveJobsCategories': function(event, template){
		stopEvent(event, template, this);
    console.log("result", event.target);
    Meteor.callWithLock("saveJobCategories", template.selectedLang.get(), template.selectedJob.get(), $(event.target.selectedCategories).val(), async function(error, result){
      if(!processError(error, 667)){
        Meteor.setTimeout(async ()=>{
          refreshJobs(template.baseLanguages, template.jobs);
          const {default: toastr} = await import('/imports/tools/client/toastr.js');
          toastr.success("Job updated.");
          template.selectedJob.set(null);
        }, 1000);
      }
    });
  },
});


Template.adminSessionsList.onCreated(function () {
	this.subscribe("aUserInfo");
	this.subscribe("currentSessionsCount");
	this.subscribe("SessionsMultipleCount");
	this.subscribe("SessionsNMultipleCount");
	this.subscribe("SessionsIdleCount");
	this.subscribe("aAppwsName");

  this.subscribe('admin-sessions-count',
    Router.getQueryParam('search'),
  );
  this.subscribe('admin-sessions',
    Number.parseInt(Router.getQueryParam('skip')) || 0,
    Number.parseInt(Router.getQueryParam('limit')) || defaultPageSize,
    Router.getQueryParam('search'),
    getSortParam()
  );
});

Template.adminSessionsList.helpers({
  sortFieldIndicator,
  defaultPageSize,
  sessions: function(){
    return UserConnections.find({}, {sort: getSortParam() || {on: -1}});
  },
  appLink: function (value) {
    if (value){
      const app = Applications.findOne({ _id: value });
      if (app){
        SimLog.findIn([value]);
        const ws = Workspaces.findOne({ _id: app.orgId });
        return `<a href="${Router.currentLocale()}/a/${app.urlid}">${Locale.field(app, 'name', app)}</a>` + (ws)?` ( <a href="${Router.currentLocale()}/w/${ws.urlid}">${ws.name}</a> )`:'';
      }else{
        return "Could not be retrieved";
      }
    }
  },
});

Template.adminSessionsList.events({
  'click .event_sortBy': sortByEvent,
  'click .event_userInfo': async function (event, template) {
  	stopEvent(event, template, this);
  	const { Popups } = await import('/imports/tools/client/popups/');
  	await Popups.template(Template.singleUserInfo, {data: {userId: this.session.userId}, width: "medium"});
  }
});


// Template.serverInfo.helpers({
//  defaultPageSize,
//   serverInfo: function(){
//     return ReactiveMethod.call("serverInfo");
//   }
// });
