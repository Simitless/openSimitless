// import Social from '/imports/tools/client/social/';

import { SimLog } from '/imports/tools/simlog.js';

import './social.html';
import './facebook.js';
import './googleplus.js';
import './pinterest.js';
import './twitter.js';

export const Social = {
  location: {
    host: Meteor.bindEnvironment(function() {
      return Meteor.absoluteUrl().replace(/^http:\/\/|^https:\/\//, '').replace(/\/$/, '');
    }),
    href: Meteor.bindEnvironment(function() {
      return Meteor.absoluteUrl().replace(/\/$/, '') + location.pathname;
    }),
    origin: Meteor.bindEnvironment(function() {
      return Meteor.absoluteUrl().replace(/\/$/, '');
    }),
    pathname: Meteor.bindEnvironment(function() {
      return location.pathname;
    }),
    hostname: Meteor.bindEnvironment(function() {
      return Meteor.absoluteUrl().replace(/^http:\/\/|^https:\/\//, '').replace(/\/$/, '');
    })
  },
};


function script_loader(url, id, d) {
  var fjs, js;
  if (d == null) {
    d = document;
  }
  if (!d.getElementById(id)) {
    fjs = d.getElementsByTagName('script')[0];
    js = d.createElement('script');
    js.async = true;
    js.id = id;
    js.src = url;
    return fjs.parentNode.insertBefore(js, fjs);
  }
};

//console.log("LOAD SOCIAL SCRIPTS");
try{
  script_loader('//platform.twitter.com/widgets.js', 'twitter-wjs');

  window.fbAsyncInit = function() {
    FB.init({
      'appId': Meteor.settings.public.Facebook.appId,
      'version': 'v2.3',
    });
  };
  if($('#fb-root').get(0) == null) {
    $('<div id="fb-root"></div>').appendTo('body');
  }
  script_loader('//connect.facebook.net/en_US/sdk.js', 'facebook-jssdk');
}catch(error){
  SimLog.catch(error);
}
console.log("DONE LOADING SOCIAL SCRIPTS");
