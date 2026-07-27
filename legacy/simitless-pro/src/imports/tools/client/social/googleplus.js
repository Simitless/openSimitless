import { Template } from 'meteor/templating';
import { Social } from '/imports/tools/client/social/';
import './googleplus.html';

Template.social_googleplus.onRendered(function() {
  if (!this.data) {
    return;
  }
  return this.autorun(function() {
    var data, description, href, img, itemtype, ref, ref1, template, title, url;
    template = Template.instance();
    data = Template.currentData();
    $('meta[itemscope]').remove();
    description = ((ref = data.googleplus) != null ? ref.description : void 0) || data.excerpt || data.description || data.summary;
    url = data.url || Social.location.origin() + Social.location.pathname();
    title = data.title;
    itemtype = ((ref1 = data.googleplus) != null ? ref1.itemtype : void 0) || 'Article';
    $('html').attr('itemscope', '').attr('itemtype', "https://schema.org/" + itemtype);
    $('<meta>', {
      itemprop: 'name',
      content: Social.location.hostname()
    }).appendTo('head');
    $('<meta>', {
      itemprop: 'url',
      content: url
    }).appendTo('head');
    $('<meta>', {
      itemprop: 'description',
      content: description
    }).appendTo('head');
    if (data.thumbnail) {
      if (typeof data.thumbnail === "function") {
        img = data.thumbnail();
      } else {
        img = data.thumbnail;
      }
    }
    if (img) {
      if (!/^http(s?):\/\/+/.test(img)) {
        img = Social.location.origin() + img;
      }
    }
    $('<meta>', {
      itemprop: 'image',
      content: img
    }).appendTo('head');
    href = "https://plus.google.com/share?url=" + url;
    return template.$(".googleplus-share").attr("href", href);
  });
});
