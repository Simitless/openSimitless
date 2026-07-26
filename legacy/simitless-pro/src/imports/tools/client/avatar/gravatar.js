/* global CryptoJS, _ */
import CryptoJS from './MD5.js';

// import Gravatar from '/imports/tools/client/avatar/gravatar.js';
// based on  https://github.com/p-j/meteor-gravatar/blob/master/gravatar.js
const Gravatar = {
  imageUrl: function (emailOrHash, options) {
    let url = 'https://secure.gravatar.com/avatar/'  // Want HTTPS
    + (/^[a-f0-9]{32}$/i.test(emailOrHash.trim().toLowerCase()))? emailOrHash : CryptoJS.MD5(emailOrHash.trim().toLowerCase()).toString() // Is it an MD5 already ?
    // Have any options to pass ?
    const params = _.map(options || {}, function (val, key){
      return key + '=' + encodeURIComponent(val)
    }).join('&');

    // console.log("gravatar", {params, url});
    return (params.length > 0) ? url+'?'+params : url
  }
};

export default Gravatar;
