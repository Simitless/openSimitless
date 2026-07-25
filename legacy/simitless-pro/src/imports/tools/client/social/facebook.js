import { Template } from 'meteor/templating';
import { Social } from '/imports/tools/client/social/';
import './facebook.html';

Template.social_facebook.onRendered(function() {
  var attach_share_handler;
  if (!this.data) {
    return;
  }
  attach_share_handler = _.once(function(handler) {
    if (_.isFunction(handler)) {
      return Template.instance().$('.fb-share').click(handler);
    }
  });
  return this.autorun(function() {
    var author, data, description, href, img, publisher, ref, ref1, ref2, ref3, ref4, title, url;
    data = Template.currentData();
    $('meta[property^="og:"]').remove();
    $('<meta>', {
      property: 'og:type',
      content: 'article'
    }).appendTo('head');
    $('<meta>', {
      property: 'og:site_name',
      content: Social.location.hostname()
    }).appendTo('head');
    url = ((ref = data.facebook) != null ? ref.url : void 0) || data.url;
    url = _.isString(url) && url.length ? url : Social.location.href();
    $('<meta>', {
      property: 'og:url',
      content: url
    }).appendTo('head');
    title = ((ref1 = data.facebook) != null ? ref1.title : void 0) || data.title;
    if (_.isString(title) && title.length) {
      $('<meta>', {
        property: 'og:title',
        content: title
      }).appendTo('head');
    } else {
      title = '';
    }
    description = ((ref2 = data.facebook) != null ? ref2.description : void 0) || data.excerpt || data.description || data.summary;
    if (_.isString(description) && description.length) {
      $('<meta>', {
        property: 'og:description',
        content: description
      }).appendTo('head');
    } else {
      description = '';
    }
    author = ((ref3 = data.facebook) != null ? ref3.author : void 0) || data.author;
    if (_.isString(author) && author.length) {
      $('<meta>', {
        property: 'article:author',
        content: author
      }).appendTo('head');
    } else {
      author = '';
    }
    publisher = ((ref4 = data.facebook) != null ? ref4.publisher : void 0) || data.publisher;
    if (_.isString(publisher) && publisher.length) {
      $('<meta>', {
        property: 'article:publisher',
        content: publisher
      }).appendTo('head');
    } else {
      publisher = '';
    }
    if (data.thumbnail != null) {
      img = _.isFunction(data.thumbnail) ? data.thumbnail() : data.thumbnail;
      if (_.isString(img) && img.length) {
        if (!/^http(s?):\/\/+/.test(img)) {
          img = Social.location.origin() + img;
        }
        $('<meta>', {
          property: 'og:image',
          content: img
        }).appendTo('head');
      } else {
        img = '';
      }
    }
    if (Meteor.settings.public.Facebook.appId != null) {
      $('<meta>', {
        property: 'fb:app_id',
        content: Meteor.settings.public.Facebook.appId
      }).appendTo('head');
      return attach_share_handler(function(evt) {
        evt.preventDefault();
        return FB.ui({
          method: 'share',
          display: 'popup',
          href: url
        }, function(res) {
          return res;
        });
      });
    } else {
      href = "https://www.facebook.com/sharer/sharer.php?s=100&p[url]=" + (encodeURIComponent(url)) + "&p[title]=" + (encodeURIComponent(title)) + "&p[summary]=" + (encodeURIComponent(description));
      if (img) {
        href += "&p[images][0]=" + (encodeURIComponent(img));
      }
      return Template.instance().$(".fb-share").attr("href", href);
    }
  });
});
