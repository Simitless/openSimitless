import { Template } from 'meteor/templating';
import { Social } from '/imports/tools/client/social/';
import './pinterest.html';

Template.social_pinterest.onRendered(function() {
  if (!this.data) {
    return;
  }
  return this.autorun(function() {
    var data, description, href, preferred_url, ref, template, url;
    template = Template.instance();
    data = Template.currentData();
    preferred_url = data.url || Social.location.origin() + Social.location.pathname();
    url = encodeURIComponent(preferred_url);
    description = encodeURIComponent(((ref = data.pinterest) != null ? ref.description : void 0) || data.description);
    href = "https://www.pinterest.com/pin/create/button/?url=" + url + "&media=" + data.media + "&description=" + description;
    return template.$('.pinterest-share').attr('href', href);
  });
});

Template.social_pinterest.events({
  'click a': function(event, template) {
    event.preventDefault();
    return window.open($(template.find('.pinterest-share')).attr('href'), 'pinterest_window', 'width=750, height=650');
  }
});
