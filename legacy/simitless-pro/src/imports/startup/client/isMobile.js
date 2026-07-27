import { Meteor } from 'meteor/meteor';

Meteor.isMobile = (navigator.userAgentData && navigator.userAgentData.mobile) || /Android|webOS|iPhone|iPad|iPod|BlackBerry/i.test(navigator.userAgent);
