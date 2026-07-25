import { Template } from 'meteor/templating';
import { Social } from '/imports/tools/client/social/';
import './twitter.html';

Template.social_twitter.onRendered(function() {
  if (!this.data) {
    return;
  }
  return this.autorun(function() {
    var author, data, description, hashtags, href, img, ref, ref1, ref2, ref3, ref4, title, url;
    data = Template.currentData();
    $('meta[property^="twitter:"]').remove();
    $('<meta>', {
      property: 'twitter:card',
      content: 'summary'
    }).appendTo('head');
    url = ((ref = data.twitter) != null ? ref.url : void 0) || data.url;
    url = _.isString(url) && url.length ? url : Social.location.origin() + Social.location.pathname();
    $('<meta>', {
      property: 'twitter:url',
      content: url
    }).appendTo('head');
    author = ((ref1 = data.twitter) != null ? ref1.author : void 0) || data.author;
    if (_.isString(author) && author.length) {
      $('<meta>', {
        property: 'twitter:creator',
        content: author
      }).appendTo('head');
    } else {
      author = '';
    }
    title = ((ref2 = data.twitter) != null ? ref2.title : void 0) || data.title;
    if (_.isString(title) && title.length) {
      $('<meta>', {
        property: 'twitter:title',
        content: title
      }).appendTo('head');
    } else {
      title = '';
    }
    description = ((ref3 = data.twitter) != null ? ref3.description : void 0) || data.excerpt || data.description || data.summary;
    if (_.isString(description) && description.length) {
      $('<meta>', {
        property: 'twitter:description',
        content: description
      }).appendTo('head');
    } else {
      description = '';
    }
    if (data.thumbnail != null) {
      img = _.isFunction(data.thumbnail) ? data.thumbnail() : data.thumbnail;
      if (_.isString(img) && img.length) {
        if (!/^http(s?):\/\/+/.test(img)) {
          img = Social.location.origin() + img;
        }
        $('<meta>', {
          property: 'twitter:image',
          content: img
        }).appendTo('head');
      } else {
        img = '';
      }
    }
    href = "https://twitter.com/intent/tweet?url=" + (encodeURIComponent(url)) + "&text=" + (encodeURIComponent(title));
    hashtags = ((ref4 = data.twitter) != null ? ref4.hashtags : void 0) || data.hashtags;
    if (_.isString(hashtags) && hashtags.length) {
      href += "&hashtags=" + (encodeURIComponent(hashtags));
    }
    if (author) {
      href += "&via=" + (encodeURIComponent(author));
    }
    return Template.instance().$(".tw-share").attr("href", href);
  });
});
