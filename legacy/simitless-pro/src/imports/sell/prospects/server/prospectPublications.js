import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { Prospects } from '/imports/database/collections/prospects.js';
import { Applications } from '/imports/database/collections/applications.js';
import {check, Match} from '/imports/security/extendCheck.js';

Meteor.publishComposite("prospectsUrlId", function (urlid) {
  SimLog.publish(this, {urlid});
  try{
    return {
      find: function(){
        check(arguments, [Match.Any]);
        return Applications.find({$or: [{_id: urlid}, {urlid: urlid}]}, {fields: {_id: 1, urlid: 1, i18n: 1, lang: 1, icon: 1, orgId: 1}});
      },
      children: [
        {
          find: function(app){
            check(app, Match.ObjectIncluding({_id: Match.DocumentId}));
            return Prospects.find({appId: app._id});
          }
        },
      ]
    }
  }catch(error){
    error.origin = this._name;
    error.args = arguments;
    SimLog.catch(error);
    this.ready();
  }
});
