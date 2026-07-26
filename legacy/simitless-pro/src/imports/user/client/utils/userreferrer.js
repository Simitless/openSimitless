import { Template } from 'meteor/templating';
import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import { formatDate } from '/imports/tools/client/formatDate.js';
import { formatPrice } from '/imports/tools/client/formatPrice.js';
import './userreferrer.html';
import { buildRefUrl } from '/imports/user/client/utils/buildRefUrl.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import Users from '/imports/tools/users.js';


Template.userreferrer.onCreated(function () {
  this.subscribe('users.referred');
});

Template.userreferrer.helpers({
  getRefUrl: (refcode)=>{
    return buildRefUrl(refcode, Router.currentLocale());
  },
  getReferredUsers: (refcode)=>{
    return Meteor.users.find({$or: [{lastReferrer: refcode}, {allReferrers: refcode}]});
  },
  getReferredWorkspaces: (refcode)=>{
    return Workspaces.find({referrer: refcode});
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


Template.userreferrer.events({
	'click .event_copyRefLink': async function(event, template){
		stopEvent(event, template, this);

		const {default: copy} = await import('copy-to-clipboard');
		const {default: toastr} = await import('/imports/tools/client/toastr.js');
		if(copy(buildRefUrl(template.data.user.refcode, Router.currentLocale()),{
				debug: Meteor.isDevelopment,
				message: Locale.translate('data_press_copy'),
			})){
				toastr.success(Locale.translate('data_copied'));
		}else{
			toastr.error(Locale.translate('data_cannot_copy'));
		}
	},
});
