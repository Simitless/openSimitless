import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
import '/imports/security/client/loginButton.js';
import './404.html';
import './404.css';
import '/imports/style/delay.css';
import '/imports/tools/client/blazeHelpers/logics.js';

Template.error404.onCreated(function(){
  this.autorun(function () {
    const context = Template.currentData();
    console.warn("page show error 403/404", "error location ID: " + context.id, context);
  });
});
