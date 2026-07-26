import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Blaze } from 'meteor/blaze';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Notifications } from '/imports/database/collections/notifications.js';
import { NotificationsLib } from './notificationsTools.js';
import { throttleInput } from '/imports/tools/client/throttleInput.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import moment from '/imports/tools/client/momentWithLocale.js';
import '/imports/security/client/checklogged.js';
import './notifications.html';
import '/imports/style/glowBox.css';
import '/imports/tools/client/avatar/avatar.js';
import './notifications.css';

const toastNotification = _.throttle(async function(){
  const {default: toastr} = await import('/imports/tools/client/toastr.js');
  toastr.success("<a href='"+Router.currentLocale()+"/notifications'>You received a new notification!</a>", "New Notification!");
}, 10000);

﻿Template.notifications.onCreated(function () {
  const templateCreationDate = moment();

  this.notificationLimit = new ReactiveVar(5);
  this.totalNotificationCount = new ReactiveVar();
  this.showRead = new ReactiveVar(false);
  this.showSent = new ReactiveVar(false);
  this.filterStatus = new ReactiveVar(NotificationsLib.getPrioritys(false));
  this.searchByUsername = new ReactiveVar();
  this.templateCreationDate = new ReactiveVar(templateCreationDate);
  this.userFilterSettings = new ReactiveVar({ userids: _.uniq(Notifications.find().fetch().map((event) => { return event.from; }).concat(Notifications.find().fetch().map((event) => { return event.to; }))), searchByUsername: this.searchByUsername.get() });
  this.userids = new ReactiveVar(_.uniq(_.flatten(Notifications.find().fetch().map((event) => { return [event.from, event.to]; }))));

  this.autorun(() => {
    this.subscribe("NotificationPageNotifications", { notiLimit: this.notificationLimit.get(), showRead: this.showRead.get(), showSent: this.showSent.get(), filterStatus: this.filterStatus.get(), searchByUsername: this.searchByUsername.get() });
    this.userids.set(_.uniq(_.flatten(Notifications.find().fetch().map((event) => { return [event.from, event.to]; }))));
    this.subscribe("NotificationPageUsersInfo", this.userids.get());
    this.totalNotificationCount.set(Counter.get("NotificationsC"));
  });

  Notifications.find({}, { sort: { on: -1 } }).observeChanges({
    added: (id, doc)=>{
      //console.log("OBSERVER 9 ADDED");
      if (moment(doc.createdAt).diff(templateCreationDate) > 0 && doc.from !== Meteor.userId()) toastNotification();
    }
  });
});

Template.notifications.helpers({
  notification() {
    return Notifications.find({}, { sort: { createdAt: -1 } }).fetch();
  },
  moreNotificationsExist() {
    return Template.instance().notificationLimit.get() < Template.instance().totalNotificationCount.get();
  },
  searchByUsername() {
    return Template.instance().searchByUsername.get();
  },
  possibleStatus() {
    let result = [];
    let arr1 = NotificationsLib.getPrioritys(false);
    let arr2 = NotificationsLib.getPrioritys(true);
    for (let i = 0; i < arr1.length; i++)
      if (Template.instance().filterStatus.get())
        if (Template.instance().filterStatus.get().indexOf(arr1[i]) !== -1)
          result.push({ value: arr1[i], capitalValue: arr2[i], optionSelected: true, valueid: arr1[i] + "_filter_" + i });
        else
          result.push({ value: arr1[i], capitalValue: arr2[i], optionSelected: false, valueid: arr1[i] + "_filter_" + i });
      else
        result.push({ value: arr1[i], capitalValue: arr2[i], optionSelected: false, valueid: arr1[i] + "_filter_" + i });
    return result;
  },
  filterRead() {
    return NotificationsLib.getReadFilters().map((event) => {
      switch (event) {
        case "read":
          return { value: event, filterReadChecked: Template.instance().showRead.get(), valueid: event + "_readFilter" };
        case "unread":
          return { value: event, filterReadChecked: !Template.instance().showRead.get(), valueid: event + "_readFilter" };
        case "both":
          return { value: event, filterReadChecked: typeof Template.instance().showRead.get() === "undefined" ? true : false, valueid: event + "_readFilter" };
      }
    });
  },
  filterSent() {
    return NotificationsLib.getSentFilters().map((event) => {
      switch (event) {
        case "sent":
          return { value: event, filterSentChecked: Template.instance().showSent.get(), valueid: event + "_sentFilter" };
        case "received":
          return { value: event, filterSentChecked: !Template.instance().showSent.get(), valueid: event + "_sentFilter" };
        case "both":
          return { value: event, filterSentChecked: typeof Template.instance().showSent.get() === "undefined" ? true : false, valueid: event + "_sentFilter" };
      }
    });
  }
});

Template.notifications.events({
  "click .event_loadMoreNotifications"(event, template) {
    stopEvent(event, template, this);
    let limit = template.notificationLimit.get();
    (template.totalNotificationCount.get() - limit) >= 5 ? limit += 5 : limit += (template.totalNotificationCount.get() - limit);
    template.notificationLimit.set(limit);
  },
});

Template.eachNotification.onCreated(function () {
  const sysMessage = this.data.from === "admin" ? true : false;
  const received = this.data.to === Meteor.userId() ? true : false;

  this.systemMessage = new ReactiveVar(sysMessage);
  this.username = new ReactiveVar();
  this.userid = new ReactiveVar();
  this.statusColor = new ReactiveVar(this.data.status);
  this.received = new ReactiveVar(received);
  this.unread = new ReactiveVar(true);

  this.autorun(() => {
    if (this.subscriptionsReady()) {
      if (this.systemMessage.get())
        this.username.set("admin");
      this.unread.set(Notifications.findOne({ _id: this.data._id }).unread ? Notifications.findOne({ _id: this.data._id }).unread : false);
    }
  });
});

Template.eachNotification.helpers({
  sysMessage() {
    return Template.instance().systemMessage.get();
  },
  userFrom() {
    if (this.from === "admin")
      return "System message";
    const sentFrom = Meteor.users.findOne({ _id: this.from });
    if (sentFrom) {
      Template.instance().username.set(sentFrom.username);
      Template.instance().userid.set(sentFrom._id);
      if (sentFrom.profile.name && sentFrom.profile.name !== "")
        return sentFrom.profile.name;
      return sentFrom.username;
    }
    return "-";
  },
  userTo() {
    const sentTo = Meteor.users.findOne({ _id: this.to });
    if (sentTo) {
      Template.instance().username.set(sentTo.username);
      Template.instance().userid.set(sentTo._id);
      if (sentTo.profile.name && sentTo.profile.name !== "")
        return sentTo.profile.name;
      return sentTo.username;
    }
    return "-";
  },
  sinceWhen() {
    if (typeof this.on != 'undefined'){
      return moment(this.on).from(moment());
    } else {
      return moment(this.createdAt).from(moment());
    }
  },
  notiData() {
    if (typeof this.on != 'undefined'){
      return moment(this.on).format("D.MM.YYYY");
    } else {
      return moment(this.createdAt).format("D.MM.YYYY");
    }
  },
  statusColor() {
    if(Template.instance().statusColor.get() === "critical"){
      return "danger";
    } else {
      return Template.instance().statusColor.get();
    }
  },
  statusTextStyle() {
    if (Template.instance().unread.get())
      return NotificationsLib.status[NotificationsLib.findStatus(this.status, false)][0];
    return "#444444";
  },
  statusText() {
    return NotificationsLib.findStatus(this.status, true);
  },
  received() {
    return Template.instance().received.get();
  }
});

Template.eachNotification.events({
  "click .event_notiMarkAsRead": function(event, template) {
    stopEvent(event, template, this);
    Meteor.callWithLock("markAsRead", this._id, processErrorLoc(440));
  },
  "click .event_notiReply": async function(event, template) {
    stopEvent(event, template, this);
    let options = {
      username: template.username.get(),
      from: this.from,
      status: this.status
    };
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.dialog({
      message: "<div id='dialogNode'></div>",
      backdrop: undefined,
      onEscape: true
    });
    notificationReplyWindow = Blaze.renderWithData(Template.notificationReply, options, document.getElementById("dialogNode")); //we render the bootbox with data which is just the id of the type we are working with
  }
});

Template.notificationReply.onCreated(function () {
  const username = (this.data && this.data.username) ? this.data.username : "";
  const from = (this.data && this.data.from) ? this.data.from : "";
  const status = (this.data && this.data.status) ? this.data.status : "info";
  const replyLimit = NotificationsLib.replyLimit;

  this.username = new ReactiveVar(username);
  this.from = new ReactiveVar(from);
  this.status = new ReactiveVar(status);
  this.replyLimit = new ReactiveVar(replyLimit);
  this.currentCharCount = new ReactiveVar(0);
  this.usernameCheck = new ReactiveVar(this.username.get() ? true : false);
});

Template.notificationReply.helpers({
  username() {
    return Template.instance().username.get();
  },
  possibleStatus() {
    let result = [];
    let arr1 = NotificationsLib.getPrioritys(false);
    let arr2 = NotificationsLib.getPrioritys(true);
    for (let i = 0; i < arr1.length; i++)
      if (Template.instance().status.get() === arr1[i])
        result.push({ value: arr1[i], capitalValue: arr2[i], selected: true });
      else
        result.push({ value: arr1[i], capitalValue: arr2[i], selected: false });
    return result;
  },
  totalCharCount() {
    return Template.instance().replyLimit.get();
  },
  currentCharCount() {
    return Template.instance().currentCharCount.get();
  },
  charLimitStyle() {
    return Template.instance().currentCharCount.get() > 0 && Template.instance().currentCharCount.get() <= Template.instance().replyLimit.get();
  }
});

Template.notificationReply.events({
  "focus/blur/change/input .event_notificationUsernameInput": throttleInput(function notificationUsernameInput(event, template) {
    stopEvent(event, template, this);
    NotificationsLib.checkIfRecipientExists(event.currentTarget, template, true);
  }),
  "focus/blur/change/input .event_notificationTextInput": throttleInput(function notificationTextInput(event, template) {
    stopEvent(event, template, this);
    NotificationsLib.messageCheck(event.currentTarget, template);
  }),
  "click .event_submitNotification": async (event, template)=>{
    stopEvent(event, template, this);
    const checkUsername = NotificationsLib.checkIfRecipientExists(template.find(".event_notificationUsernameInput"), template, true, true);
    checkUsername.then((resolve) => {
      if (resolve && NotificationsLib.messageCheck(template.find(".event_notificationTextInput"), template)) {
        const notification = {
          from: Meteor.userId(),
          to: resolve,
          status: template.find(".event_statusSelect").value,
          message: template.find(".event_notificationTextInput").value
        };
        Meteor.callWithLock("addNotification", notification, async (error, result) => {
          if (!processError(error,222)){
            const {default: toastr} = await import('/imports/tools/client/toastr.js');
            toastr.success(Locale.translate('notif_message_sent', {username: template.find(".event_notificationUsernameInput").value}), Locale.translate('notif_message_sent_title'));
          }
          const { bootbox } = await import('/imports/tools/client/bootbox.js');
          bootbox.hideAll();
        });
      } else {
        event.currentTarget.disabled = true;
      }
    });
    console.log("DEFAULT CLOSE, notification may not have been sent.");
    const { bootbox } = await import('/imports/tools/client/bootbox.js');
    bootbox.hideAll();
  }
});
