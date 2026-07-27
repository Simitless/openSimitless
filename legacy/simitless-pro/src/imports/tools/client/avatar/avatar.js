import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import Gravatar from '/imports/tools/client/avatar/gravatar.js';
import './avatar.html';
import './avatar.css';



// Get the initials of the user
// function getInitials(user){
//
// }

// This property defines the various image sizes available. Numbers are not use, just a reference.
const imageSizes = {
  "extra-large": 150,
  "large": 80,
  "small": 30,
  "extra-small": 20
};

Template.avatar.helpers({
  getUser: (userId, user)=>{
    return user || Meteor.users.findOne(userId) || (!userId && !user && Meteor.user()) || null;
  },
  sizeClass: (size)=>{ // Returns the size class to use for an avatar Defaults are 'large', 'small', 'extra-small', but user can add new ones
    return imageSizes[size] ? 'avatar-'+size : ''
  },
  shapeClass: (shape)=>{
    return _.contains(['rounded', 'circle'], shape) ? 'avatar-' + shape : '';
  },
  imageUrl: (user)=>{
    if (user && user.profile && user.profile.avatarUrl) {
      return user && user.profile && user.profile.avatarUrl;
    }else{
      const services = user && user.services || {}; // Get the account service to use for the user's avatar, Priority: Twitter > Facebook > Google > GitHub > Instagram > Linkedin
      const service = _.find([['twitter', 'profile_image_url_https'], ['facebook', 'id'], ['google', 'picture'], ['github', 'username'], ['instagram', 'profile_picture'], ['linkedin', 'pictureUrl']], function(s) { return !!services[s[0]] && s[1].length && !!services[s[0]][s[1]]; });
      const svc = service && service[0] || 'none';

      if (svc === 'twitter') { // use larger image (200x200 is smallest custom option)
        return user.services.twitter.profile_image_url_https.replace('_normal.', '_200x200.');
      }else if (svc === 'facebook') { // use larger image (~200x200)
        return 'https://graph.facebook.com/' + user.services.facebook.id + '/picture/?type=large';
      }else if (svc === 'google') {
        return user.services.google.picture;
      }else if (svc === 'github') {
        return 'https://avatars.githubusercontent.com/' + user.services.github.username + '?s=200';
      }else if (svc === 'instagram') {
        return user.services.instagram.profile_picture;
      }else if (svc === 'linkedin') {
        return user.services.linkedin.pictureUrl;
      }else if (svc === 'none') {
        const email = user && user.emails && _.pluck(user.emails, 'address')[0];
        if(email){
          return Gravatar.imageUrl(email, {
            default: '404', // Initials are shown when Gravatar returns 404.
            size: 200, // use 200x200 like twitter and facebook above (might be useful later)
          });
        }
      }
    }
  },
  initialsText: (user, initials)=>{
    if(initials) return initials;
    else{
      const parts = ((user && user.profile && user.profile.name) || (user && user.username) || '').split(' '); // Limit getInitials to first and last initial to avoid problems with very long multi-part names (e.g. "Jose Manuel Garcia Galvez")
      if(parts && parts.length > 0){
        let initials = _.first(parts).charAt(0).toUpperCase();
        if (parts.length > 1) {
          initials += _.last(parts).charAt(0).toUpperCase();
        }
        return initials;
      }else return '-_-';
    }
  }
});
