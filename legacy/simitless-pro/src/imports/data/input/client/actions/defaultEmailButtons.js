import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import './defaultEmailButtons.html';


const services = [
  {name: 'Mailto:',               url: 'mailto:?[EMAILS]',     class:'btn-outline-success fs-3'},
  {name: 'Gmail',                 url: 'https://mail.google.com/mail/?view=cm&fs=1&[EMAILS]'},
  {name: 'AOL',                   url: 'https://mail.aol.com/webmail-std/en-us/ComposeMessage?[EMAILS]'},
  {name: 'FastMail',              url: 'https://www.fastmail.com/mail/compose:[EMAILS]'},
  {name: 'Outlook',               url: 'https://outlook.live.com/owa/?path=/mail/action/compose&[EMAILS]'},
  {name: 'Zoho',                  url: 'hhttps://mail.zoho.com/zm/#compose?[EMAILS]'},
  // {name: 'Mail.com',              url: ''},
  {name: 'Yahoo! Mail',           url: 'https://compose.mail.yahoo.com/?[EMAILS]'},
  // {name: 'ProtonMail',            url: ''},
  {name: 'Tutanota',              url: 'https://mail.tutanota.com/login?requestedPath=/mailto#url=mailto:[EMAILS]'},
  {name: 'iCloud Mail',           url: 'https://www.icloud.com/message/current/en-us/#compose?[EMAILS]'},
  {name: 'GMX Mail',              url: 'https://3c.gmx.net/mail/client/mail/mailto?editorAction=NEW&[EMAILS]'},
  // {name: 'Mozilla Thunderbird',   url: ''},
  {name: 'Yandex Mail',           url: 'https://mail.yandex.com/#compose?[EMAILS]'}
];


Template.defaultEmailButtons.helpers({
  services,
  getDestination: (emails)=>{
    const user = (emails && emails.length > 1) && Meteor.user();
    return (emails.length == 1)? 'to='+emails[0]: 'to='+((user && user.emails && user.emails[0] && user.emails[0].address) || "")+'&bcc='+emails.join(',');
  },
  buildEmailUrl: (url, destination)=>{
    return url.replace('[EMAILS]', destination);
  }
});
